
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Auth } from '../../services/auth';
import { useApiResource } from '../../services/useApiResource';
import MinhaConta from '../../components/MinhaConta';

function escaparHtml(valor) {
  return String(valor ?? '—').replace(/[&<>"']/g, (caractere) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[caractere]);
}

function dataPtBr(valor) {
  if (!valor) return '—';
  const data = new Date(valor);
  return Number.isNaN(data.getTime()) ? '—' : data.toLocaleDateString('pt-BR');
}

export default function PainelEscola() {
  const navigate = useNavigate();
  const usuario = Auth.usuarioAtual();
  const { data: alunos, loading: carregandoAlunos, error: erroAlunos } = useApiResource('/students', 'alunos');
  const { data: alertas, loading: carregandoAlertas, error: erroAlertas } = useApiResource('/alerts', 'alertas');
  const { data: intervencoes, loading: carregandoIntervencoes, error: erroIntervencoes } = useApiResource('/interventions', 'intervencoes');
  const [erroRelatorio, setErroRelatorio] = useState('');
  const metricas = {
    alertasAResponder: alertas.filter((alerta) => ['new', 'in_progress'].includes(alerta.status)).length,
    alertasEmAtraso: alertas.filter((alerta) => alerta.status === 'overdue').length,
    intervencoes: intervencoes.length,
    alunos: alunos.length,
  };

  function sair() {
    Auth.sair();
    navigate('/login');
  }

  function gerarRelatorio() {
    setErroRelatorio('');
    const janela = window.open('', '_blank');
    if (!janela) {
      setErroRelatorio('O navegador bloqueou a abertura do relatório. Permita pop-ups para este sistema e tente novamente.');
      return;
    }

    const agora = new Date();
    const contagemStatus = {
      new: alertas.filter((alerta) => alerta.status === 'new').length,
      in_progress: alertas.filter((alerta) => alerta.status === 'in_progress').length,
      overdue: alertas.filter((alerta) => alerta.status === 'overdue').length,
      resolved: alertas.filter((alerta) => alerta.status === 'resolved').length,
    };
    const rotulosStatus = { new: 'Novo', in_progress: 'Em acompanhamento', overdue: 'Em atraso', resolved: 'Concluído' };
    const rotulosRisco = { high: 'Alto', medium: 'Médio', low: 'Baixo' };
    const listaAlertas = alertas.length
      ? alertas.map((alerta) => `<tr><td>${escaparHtml(dataPtBr(alerta.created_at))}</td><td>${escaparHtml(alerta.student_name)}</td><td>${escaparHtml(alerta.class_name)}</td><td>${escaparHtml(rotulosRisco[alerta.risk_level] || '—')}</td><td>${escaparHtml(rotulosStatus[alerta.status] || alerta.status)}</td><td>${escaparHtml(alerta.summary)}</td></tr>`).join('')
      : '<tr><td colspan="6">Nenhum alerta encontrado no período disponível.</td></tr>';
    const listaIntervencoes = intervencoes.length
      ? intervencoes.map((intervencao) => `<tr><td>${escaparHtml(dataPtBr(intervencao.occurred_at || intervencao.created_at))}</td><td>${escaparHtml(intervencao.student_name)}</td><td>${escaparHtml(intervencao.kind)}</td><td>${escaparHtml(intervencao.description)}</td><td>${escaparHtml(intervencao.outcome)}</td><td>${escaparHtml(intervencao.created_by_name)}</td></tr>`).join('')
      : '<tr><td colspan="6">Nenhuma intervenção registrada.</td></tr>';

    janela.document.open();
    janela.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Relatório da escola - Âncora</title><style>
      :root{font-family:Arial,sans-serif;color:#1f2937}body{margin:0;background:#f3f5f8}.pagina{max-width:1100px;margin:32px auto;background:#fff;padding:40px;box-shadow:0 2px 12px #0001}header{display:flex;justify-content:space-between;gap:20px;border-bottom:2px solid #1d4ed8;padding-bottom:20px;margin-bottom:28px}.marca{color:#1d4ed8;font-weight:700;letter-spacing:.08em;text-transform:uppercase;font-size:12px}h1{margin:8px 0;font-size:28px}h2{font-size:18px;margin:28px 0 12px}.meta{color:#64748b;font-size:13px;line-height:1.6}.acao{border:0;border-radius:6px;padding:10px 16px;background:#1d4ed8;color:#fff;font-weight:600;cursor:pointer;align-self:flex-start}.resumo{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}.indicador{border:1px solid #e2e8f0;border-radius:8px;padding:16px}.indicador span{display:block;color:#64748b;font-size:12px}.indicador strong{display:block;font-size:24px;margin-top:6px}table{width:100%;border-collapse:collapse;font-size:12px}th,td{text-align:left;padding:9px 8px;border-bottom:1px solid #e2e8f0;vertical-align:top}th{background:#f8fafc;color:#334155}.nota{font-size:12px;color:#64748b;margin-top:28px}@media(max-width:700px){.pagina{margin:0;padding:20px}.resumo{grid-template-columns:repeat(2,1fr)}header{flex-direction:column}table{font-size:11px}}@media print{body{background:#fff}.pagina{max-width:none;margin:0;padding:0;box-shadow:none}.acao{display:none}h2{break-after:avoid}table{break-inside:auto}tr{break-inside:avoid}thead{display:table-header-group}}
      </style></head><body><main class="pagina"><header><div><div class="marca">Sistema Âncora</div><h1>Relatório da escola</h1><div class="meta">${escaparHtml(usuario?.escola || 'Escola não informada')}<br>Gerado em ${escaparHtml(agora.toLocaleString('pt-BR'))}</div></div><button class="acao" onclick="window.print()">Imprimir ou salvar em PDF</button></header>
      <section><h2>Resumo dos indicadores</h2><div class="resumo"><div class="indicador"><span>Alunos ativos</span><strong>${alunos.length}</strong></div><div class="indicador"><span>Alertas a responder</span><strong>${contagemStatus.new + contagemStatus.in_progress}</strong></div><div class="indicador"><span>Alertas em atraso</span><strong>${contagemStatus.overdue}</strong></div><div class="indicador"><span>Intervenções registradas</span><strong>${intervencoes.length}</strong></div></div></section>
      <section><h2>Situação dos alertas</h2><table><thead><tr><th>Status</th><th>Quantidade</th></tr></thead><tbody>${Object.entries(rotulosStatus).map(([status, rotulo]) => `<tr><td>${rotulo}</td><td>${contagemStatus[status]}</td></tr>`).join('')}</tbody></table></section>
      <section><h2>Alertas da escola (${alertas.length})</h2><table><thead><tr><th>Data</th><th>Aluno</th><th>Turma</th><th>Risco</th><th>Status</th><th>Resumo</th></tr></thead><tbody>${listaAlertas}</tbody></table></section>
      <section><h2>Intervenções registradas (${intervencoes.length})</h2><table><thead><tr><th>Data</th><th>Aluno</th><th>Tipo</th><th>Descrição</th><th>Resultado</th><th>Registrado por</th></tr></thead><tbody>${listaIntervencoes}</tbody></table></section>
      <p class="nota">Relatório preenchido automaticamente com os dados disponíveis no Âncora no momento da geração.</p></main></body></html>`);
    janela.document.close();
  }

  // Indicadores da escola preenchidos com os dados carregados pela API.
  const indicadores = [
    {
      titulo: 'Alertas a responder',
      descricao: 'Alertas que precisam de atenção.',
      cor: 'primary',
    },
    {
      titulo: 'Alertas em atraso',
      descricao: 'Alertas pendentes fora do prazo.',
      cor: 'danger',
    },
    {
      titulo: 'Intervenções feitas',
      descricao: 'Ações de acompanhamento realizadas.',
      cor: 'primary',
    },
    {
      titulo: 'Quantidade de alunos',
      descricao: 'Total de alunos da escola.',
      cor: 'primary',
    },
  ];

  return (
    <main className="container-fluid py-4 px-3 px-md-4">
      <header className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
        <div>
          <span className="small text-primary fw-bold text-uppercase">Área da direção</span>
          <div className="text-secondary small">{usuario?.nome} · {usuario?.escola}</div>
        </div>
        <nav className="d-flex flex-wrap align-items-center gap-2" aria-label="Navegação da direção">
          <Link to="/alunos" className="btn btn-outline-primary btn-sm">Alunos</Link>
          <Link to="/ocorrencias" className="btn btn-outline-primary btn-sm">Ocorrências</Link>
          <Link to="/contas" className="btn btn-outline-primary btn-sm">Contas</Link>
          <MinhaConta />
          <button type="button" className="btn btn-outline-secondary btn-sm" onClick={sair}>Sair</button>
        </nav>
      </header>
      {(erroAlunos || erroAlertas || erroIntervencoes) && <div className="alert alert-danger">{erroAlunos || erroAlertas || erroIntervencoes}</div>}
      {erroRelatorio && <div className="alert alert-warning" role="alert">{erroRelatorio}</div>}
      {/* Cabeçalho da página */}
      <header className="mb-4">
        <h1 className="fw-bold mb-2">
          Painel da Escola
        </h1>

        <p className="text-secondary mb-0">
          Acompanhe os indicadores e o desempenho geral da escola.
        </p>
      </header>

      {/* Cartões com os indicadores */}
      <section className="row g-3 mb-4">
        {indicadores.map((indicador) => (
          <div
            className="col-12 col-sm-6 col-xl-3"
            key={indicador.titulo}
          >
            <article
              className={`card h-100 border-0 border-start border-4 border-${indicador.cor} shadow-sm`}
            >
              <div className="card-body p-4">
                <h2 className="fs-6 fw-bold mb-3">
                  {indicador.titulo}
                </h2>

                <p className="text-secondary small mb-3">
                  {indicador.descricao}
                </p>

                <p className="fw-semibold mb-0">{({ 'Alertas a responder': metricas.alertasAResponder, 'Alertas em atraso': metricas.alertasEmAtraso, 'Intervenções feitas': metricas.intervencoes, 'Quantidade de alunos': metricas.alunos })[indicador.titulo]}</p>
              </div>
            </article>
          </div>
        ))}
      </section>

      {/* Área de desempenho geral */}
      <section className="card border-0 shadow-sm mb-4">
        <div className="card-body p-4">
          <h2 className="h5 fw-bold mb-3">
            Desempenho geral da escola
          </h2>

          <p className="text-secondary mb-0">
            Sem dados disponíveis para apresentar o desempenho
            geral da escola.
          </p>
        </div>
      </section>

      {/* Área de geração do relatório */}
      <section className="card border-0 shadow-sm">
        <div className="card-body p-4 d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-3">
          <div>
            <h2 className="h5 fw-bold mb-2">
              Relatório da escola
            </h2>

            <p className="text-secondary mb-0">
              Gere um relatório com os indicadores da escola.
            </p>
          </div>

          <button
            type="button"
            className="btn btn-primary"
            onClick={gerarRelatorio}
            disabled={carregandoAlunos || carregandoAlertas || carregandoIntervencoes || Boolean(erroAlunos || erroAlertas || erroIntervencoes)}
          >
            {carregandoAlunos || carregandoAlertas || carregandoIntervencoes ? 'Carregando dados…' : 'Gerar relatório'}
          </button>
        </div>
      </section>
    </main>
  );
}
