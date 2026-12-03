from __future__ import annotations

import json
import math
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MODEL_PATH = Path(os.environ.get("MODEL_PATH", ROOT / "models" / "attendance-risk.json"))
HOST = os.environ.get("ML_HOST", "127.0.0.1")
PORT = int(os.environ.get("ML_PORT", "8000"))
TOKEN = os.environ.get("ML_SERVICE_TOKEN", "")
MAX_BODY = 2_000_000


def load_model() -> dict:
    model = json.loads(MODEL_PATH.read_text(encoding="utf-8"))
    if not isinstance(model, dict) or model.get("model") != "attendance-risk":
        raise ValueError("arquivo de modelo inválido: modelo attendance-risk esperado")
    if not isinstance(model.get("version"), str) or not model["version"]:
        raise ValueError("arquivo de modelo inválido: versão ausente")
    features = model.get("features")
    if not isinstance(features, list) or not features or any(not isinstance(name, str) for name in features):
        raise ValueError("arquivo de modelo inválido: features deve ser uma lista de nomes")
    for key, expected in (("means", len(features)), ("scales", len(features)), ("weights", len(features) + 1)):
        values = model.get(key)
        if not isinstance(values, list) or len(values) != expected or any(
            isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value)
            for value in values
        ):
            raise ValueError(f"arquivo de modelo inválido: {key} deve conter {expected} números finitos")
    if any(scale <= 0 for scale in model["scales"]):
        raise ValueError("arquivo de modelo inválido: escalas devem ser positivas")
    thresholds = model.get("thresholds")
    if (
        not isinstance(thresholds, dict)
        or any(key not in thresholds or isinstance(thresholds[key], bool) or not isinstance(thresholds[key], (int, float)) for key in ("low_max", "medium_max"))
        or not 0 <= thresholds["low_max"] < thresholds["medium_max"] <= 1
    ):
        raise ValueError("arquivo de modelo inválido: limites de risco inconsistentes")
    return model


def sigmoid(value: float) -> float:
    if value >= 0:
        z = math.exp(-min(value, 35))
        return 1 / (1 + z)
    z = math.exp(max(value, -35))
    return z / (1 + z)


def feature_value(name: str, row: dict, records: int, district: str | None, family_income: float | None, model: dict, index: int) -> float:
    if name == "absence_rate":
        return float(row["absences"]) / max(float(records), 1.0)
    if name == "average_grade_scaled":
        return float(row["average_grade"]) / 10.0
    if name == "family_income_log":
        if family_income is None:
            return model["means"][index]
        return math.log1p(family_income)
    if name.startswith("district:"):
        return float(district is not None and district.casefold() == name.split(":", 1)[1].casefold())
    raise ValueError(f"modelo contém uma feature não suportada: {name}")


def predict_one(row: dict, model: dict) -> dict:
    if not isinstance(row, dict):
        raise ValueError("cada item de features deve ser um objeto")
    student_id = row.get("student_id", row.get("studentId"))
    if not isinstance(student_id, str) or not student_id or len(student_id) > 100:
        raise ValueError("student_id deve ser um identificador opaco não vazio")
    records = row.get("attendance_records")
    absences = row.get("absences")
    excused = row.get("excused_absences")
    grade = row.get("average_grade")
    values = [records, absences, excused, grade]
    if any(isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value) for value in values):
        raise ValueError("atributos acadêmicos devem ser números finitos")
    if any(not isinstance(value, int) or isinstance(value, bool) for value in values[:3]):
        raise ValueError("contagens de frequência devem ser números inteiros")
    if records < 0 or absences < 0 or excused < 0 or absences + excused > records:
        raise ValueError("contagens de frequência inconsistentes")
    if grade < 0 or grade > 10:
        raise ValueError("average_grade deve estar entre 0 e 10")
    district = row.get("district")
    family_income = row.get("family_income")
    if district is not None and (not isinstance(district, str) or len(district) > 120):
        raise ValueError("district deve ser texto de até 120 caracteres")
    if family_income is not None and (
        isinstance(family_income, bool) or not isinstance(family_income, (int, float))
        or not math.isfinite(family_income) or family_income < 0
    ):
        raise ValueError("family_income deve ser um número finito não negativo ou nulo")
    if records == 0:
        return {"studentId": student_id, "score": 0.0, "riskLevel": "low", "summary": "Dados insuficientes para estimativa; verificar manualmente antes de encerrar o acompanhamento."}

    district = district.strip() if district else None
    standardized = [
        (feature_value(name, row, records, district, family_income, model, index) - model["means"][index]) / model["scales"][index]
        for index, name in enumerate(model["features"])
    ]
    score = sigmoid(model["weights"][0] + sum(weight * value for weight, value in zip(model["weights"][1:], standardized)))
    thresholds = model["thresholds"]
    level = "low" if score < thresholds["low_max"] else "medium" if score < thresholds["medium_max"] else "high"
    signals = []
    absence_rate = absences / max(float(records), 1.0)
    if absence_rate >= 0.2:
        signals.append("frequência registrada baixa")
    if grade <= 5:
        signals.append("média acadêmica baixa")
    if excused > 0:
        signals.append("há faltas justificadas que precisam ser contextualizadas")
    uses_context = any(name == "family_income_log" or name.startswith("district:") for name in model["features"])
    if uses_context:
        signals.append("bairro e renda familiar considerados conforme os pesos do histórico de treinamento")
    if not signals:
        signals.append("sinais agregados dentro das faixas de triagem")
    return {"studentId": student_id, "score": round(score, 4), "riskLevel": level, "summary": "Sinal para revisão humana: " + "; ".join(signals) + "."}


class Handler(BaseHTTPRequestHandler):
    server_version = "AncoraML/0.2"
    model = load_model()

    def send_json(self, status: int, body: dict, headers: dict[str, str] | None = None) -> None:
        payload = json.dumps(body, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("Cache-Control", "no-store")
        for name, value in (headers or {}).items():
            self.send_header(name, value)
        self.end_headers()
        self.wfile.write(payload)

    def method_not_allowed(self) -> None:
        self.send_json(405, {"error": "method_not_allowed"}, {"Allow": "GET, POST"})

    def do_GET(self) -> None:
        if self.path == "/health":
            return self.send_json(200, {"status": "ok", "modelVersion": self.model["version"]})
        return self.send_json(404, {"error": "not_found"})

    def do_POST(self) -> None:
        if self.path != "/predict":
            return self.send_json(404, {"error": "not_found"})
        if TOKEN and self.headers.get("Authorization") != f"Bearer {TOKEN}":
            return self.send_json(401, {"error": "unauthorized"})
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length <= 0 or length > MAX_BODY:
                return self.send_json(413, {"error": "invalid_body_size"})
            payload = json.loads(self.rfile.read(length))
            if not isinstance(payload, dict):
                return self.send_json(400, {"error": "request body must be a JSON object"})
            if payload.get("model") != "attendance-risk" or not isinstance(payload.get("features"), list):
                return self.send_json(400, {"error": "expected attendance-risk features"})
            if not payload["features"] or len(payload["features"]) > 5000:
                return self.send_json(400, {"error": "features must contain between 1 and 5000 rows"})
            predictions = [predict_one(row, self.model) for row in payload["features"]]
            return self.send_json(200, {"modelVersion": self.model["version"], "predictions": predictions})
        except (ValueError, TypeError, KeyError, UnicodeDecodeError) as error:
            return self.send_json(400, {"error": str(error)[:300]})

    def do_PUT(self) -> None:
        self.method_not_allowed()

    def do_PATCH(self) -> None:
        self.method_not_allowed()

    def do_DELETE(self) -> None:
        self.method_not_allowed()

    def do_OPTIONS(self) -> None:
        self.method_not_allowed()

    def log_message(self, fmt: str, *args) -> None:
        print(f"{self.address_string()} {fmt % args}")


if __name__ == "__main__":
    print(f"Âncora ML ouvindo em http://{HOST}:{PORT} (modelo {Handler.model['version']})")
    ThreadingHTTPServer((HOST, PORT), Handler).serve_forever()
