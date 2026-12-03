import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { apiRequest } from '../../services/api';
import { useApiResource } from '../../services/useApiResource';
import { parseDateOnly } from '../../services/dateOnly';
import {
  EtiquetaNivel,
  TextoPrazo,
} from '../../components/EtiquetasAlerta';

// Converte datas sem horário para o fuso local sem alterar o dia salvo no banco.
function formatarData(iso) {
  return parseDateOnly(iso)?.toLocaleDateString('pt-BR') || '—';
}

// Menor prazo primeiro (em atraso no topo). Concluídos (sem prazo) vão para o fim.
function ordenarPorPrazo(a, b) {
  if (a.prazoDias === null) return b.prazoDias === null ? 0 : 1;
  if (b.prazoDias === null) return -1;
  return a.prazoDias - b.prazoDias;
}

export default function AlertasRede() {
  // Os filtros ficam na URL (ex.: /admin/alertas?status=em_atraso)
  const [params, setParams] = useSearchParams();
  const [erroAcao, setErroAcao] = useState('');
  const [executandoMl, setExecutandoMl] = useState(false);
  const [resultadoMl, setResultadoMl] = useState('');

  const filtros = {
    escola: params.get('escola') || '',
    bairro: params.get('bairro') || '',
    codigo: params.get('codigo') || '',
    status: params.get('status') || '',
    nivel: params.get('nivel') || '',
  };

  function alterarFiltro(campo, valor) {
    const novos = new URLSearchParams(params);
    if (valor) {
      novos.set(campo, valor);
    } else {
      novos.delete(campo);
    }
    setParams(novos, { replace: true });
  }

  const temFiltro = Object.values(filtros).some(Boolean);

  const { data: registros, loading, error, refresh } = useApiResource('/alerts', 'alertas');
  const agora = new Date();
  const alertas = registros.map((item) => ({
    ...item,
    alunoId: item.student_id,
    aluno: item.student_name,
    escola: item.school_name,
    codigo: item.school_code,
    bairro: item.district || '—',
    data: item.created_at?.slice(0, 10),
    nivel: item.risk_level,
    prazoDias: item.due_at ? Math.ceil((parseDateOnly(item.due_at).getTime() - new Date(agora.getFullYear(), agora.getMonth(), agora.getDate()).getTime()) / 86400000) : null,
    status: item.status,
    preenchidoPor: item.intervention_by,
  }));
  const escolas = [...new Set(alertas.map((alerta) => alerta.escola))];
  const bairros = [...new Set(alertas.map((alerta) => alerta.bairro))];

  async function atualizarStatus(id, status) {
    try {
      await apiRequest(`/alerts/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
      setErroAcao('');
      await refresh();
    } catch (requestError) { setErroAcao(requestError.message); }
  }

  async function executarTriagemMl() {
    if (!window.confirm('Executar a triagem demonstrativa para até 5.000 alunos ativos da rede? O resultado cria alertas para revisão humana.')) return;
    setExecutandoMl(true);
    setErroAcao('');
    setResultadoMl('');
    try {
      const resultado = await apiRequest('/ml/runs', { method: 'POST', body: JSON.stringify({}) });
      setResultadoMl(`Triagem concluída: ${resultado.alertsCreated} alertas de risco alto ou médio entre ${resultado.predictions} alunos analisados (modelo ${resultado.modelVersion || 'sem versão informada'}).`);
      await refresh();
    } catch (requestError) {
      setErroAcao(requestError.message);
    } finally {
      setExecutandoMl(false);
    }
  }

  const visiveis = alertas
    .filter(
      (a) =>
        (!filtros.escola || a.escola === filtros.escola) &&
        (!filtros.bairro || a.bairro === filtros.bairro) &&
        (!filtros.codigo ||
          a.codigo.toLowerCase().includes(filtros.codigo.trim().toLowerCase())) &&
        (!filtros.status || a.status === filtros.status) &&
        (!filtros.nivel || a.nivel === filtros.nivel)
    )
    .sort(ordenarPorPrazo);

  return (
    <>
      <div className="d-flex flex-wrap align-items-start justify-content-between gap-3 mb-4">
        <div>
          <h1 className="h2 mb-1">Alertas da rede</h1>
          <p className="text-body-secondary mb-0">Alertas da escola/rede disponíveis para o seu perfil, ordenados pelo prazo.</p>
        </div>
        <button type="button" className="btn btn-outline-primary" onClick={executarTriagemMl} disabled={executandoMl}>
          {executandoMl ? 'Executando triagem...' : 'Executar triagem demonstrativa'}
        </button>
      </div>

      <div className="alert alert-warning" role="note">
        O modelo atual foi treinado com dados sintéticos e não foi validado para uso escolar. Use os resultados somente como apoio à revisão humana; não tome decisões automáticas com base neles.
      </div>

      {resultadoMl && <div className="alert alert-success" role="status">{resultadoMl}</div>}
      {error && <div className="alert alert-danger">{error}</div>}
      {erroAcao && <div className="alert alert-danger">{erroAcao}</div>}

      <div className="card border-0 shadow-sm mb-4">
        <div className="card-body">
          <div className="row g-3">
            <div className="col-12 col-md-6 col-lg-3">
              <label htmlFor="f-escola" className="form-label small mb-1">Escola</label>
              <select
                id="f-escola"
                className="form-select"
                value={filtros.escola}
                onChange={(e) => alterarFiltro('escola', e.target.value)}
              >
                <option value="">Todas</option>
                {escolas.map((nome) => (
                  <option key={nome} value={nome}>{nome}</option>
                ))}
              </select>
            </div>

            <div className="col-12 col-md-6 col-lg-3">
              <label htmlFor="f-bairro" className="form-label small mb-1">Bairro</label>
              <select
                id="f-bairro"
                className="form-select"
                value={filtros.bairro}
                onChange={(e) => alterarFiltro('bairro', e.target.value)}
              >
                <option value="">Todos</option>
                {bairros.map((nome) => (
                  <option key={nome} value={nome}>{nome}</option>
                ))}
              </select>
            </div>

            <div className="col-12 col-md-4 col-lg-2">
              <label htmlFor="f-codigo" className="form-label small mb-1">Código</label>
              <input
                id="f-codigo"
                type="text"
                className="form-control"
                placeholder="Ex.: EM-001"
                value={filtros.codigo}
                onChange={(e) => alterarFiltro('codigo', e.target.value)}
              />
            </div>

            <div className="col-6 col-md-4 col-lg-2">
              <label htmlFor="f-status" className="form-label small mb-1">Status</label>
              <select
                id="f-status"
                className="form-select"
                value={filtros.status}
                onChange={(e) => alterarFiltro('status', e.target.value)}
              >
                <option value="">Todos</option>
                <option value="new">Novo</option>
                <option value="in_progress">Em andamento</option>
                <option value="resolved">Concluído</option>
                <option value="overdue">Em atraso</option>
              </select>
            </div>

            <div className="col-6 col-md-4 col-lg-2">
              <label htmlFor="f-nivel" className="form-label small mb-1">Nível</label>
              <select
                id="f-nivel"
                className="form-select"
                value={filtros.nivel}
                onChange={(e) => alterarFiltro('nivel', e.target.value)}
              >
                <option value="">Todos</option>
                <option value="high">Alto</option>
                <option value="medium">Médio</option>
                <option value="low">Baixo</option>
              </select>
            </div>
          </div>

          {temFiltro && (
            <button
              type="button"
              className="btn btn-link px-0 mt-3"
              onClick={() => setParams({}, { replace: true })}
            >
              Limpar filtros
            </button>
          )}
        </div>
      </div>

      <p className="small text-body-secondary">
        {loading ? 'Carregando alertas...' : `Mostrando ${visiveis.length} de ${alertas.length} alertas`}
      </p>

      <div className="card border-0 shadow-sm">
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead>
              <tr>
                <th scope="col">Aluno</th>
                <th scope="col">Escola</th>
                <th scope="col">Data do alerta</th>
                <th scope="col">Nível</th>
                <th scope="col">Status</th>
                <th scope="col">Prazo restante</th>
                <th scope="col">Intervenção preenchida por</th>
              </tr>
            </thead>
            <tbody>
              {visiveis.length === 0 && (
                <tr>
                  <td colSpan={7} className="text-center text-body-secondary py-4">
                    Nenhum alerta encontrado com esses filtros.
                  </td>
                </tr>
              )}

              {visiveis.map((a) => (
                <tr key={a.id}>
                  <td>
                    <Link to={`/alunos/${a.alunoId}`}>{a.aluno}</Link>
                  </td>
                  <td>
                    {/* TODO: virar link para o perfil da escola quando a tela existir */}
                    <div>{a.escola}</div>
                    <div className="small text-body-secondary">
                      {a.codigo} · {a.bairro}
                    </div>
                  </td>
                  <td>{formatarData(a.data)}</td>
                  <td><EtiquetaNivel nivel={a.nivel} /></td>
                  <td><select className="form-select form-select-sm" aria-label={`Status do alerta de ${a.aluno}`} value={a.status} onChange={(event) => atualizarStatus(a.id, event.target.value)}><option value="new">Novo</option><option value="in_progress">Em andamento</option><option value="resolved">Concluído</option><option value="overdue">Em atraso</option></select></td>
                  <td><TextoPrazo dias={a.prazoDias} /></td>
                  <td>
                    {a.preenchidoPor || (
                      <span className="text-body-secondary">Ainda não preenchida</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
