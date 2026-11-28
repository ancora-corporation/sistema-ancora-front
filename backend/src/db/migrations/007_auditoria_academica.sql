CREATE TABLE IF NOT EXISTS AUDITORIA_ACADEMICA (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  aluno_id UUID NOT NULL REFERENCES ALUNO(id) ON DELETE RESTRICT,
  turma_id UUID NOT NULL REFERENCES TURMA(id) ON DELETE RESTRICT,
  usuario_id UUID NOT NULL REFERENCES USUARIO(id) ON DELETE RESTRICT,
  tipo_registro TEXT NOT NULL CHECK (tipo_registro IN ('nota', 'frequencia')),
  operacao TEXT NOT NULL CHECK (operacao IN ('insercao', 'alteracao', 'exclusao')),
  nota_id UUID,
  chamada_id UUID,
  avaliacao TEXT,
  periodo TEXT,
  data_aula DATE,
  valor_anterior JSONB,
  valor_novo JSONB,
  registro TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (
    (tipo_registro = 'nota' AND nota_id IS NOT NULL AND chamada_id IS NULL
      AND avaliacao IS NOT NULL AND periodo IS NOT NULL AND data_aula IS NULL)
    OR
    (tipo_registro = 'frequencia' AND nota_id IS NULL AND chamada_id IS NOT NULL
      AND avaliacao IS NULL AND periodo IS NULL AND data_aula IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS indice_auditoria_academica_aluno_data
  ON AUDITORIA_ACADEMICA (aluno_id, registro DESC);

CREATE INDEX IF NOT EXISTS indice_auditoria_academica_turma_data
  ON AUDITORIA_ACADEMICA (turma_id, registro DESC);
