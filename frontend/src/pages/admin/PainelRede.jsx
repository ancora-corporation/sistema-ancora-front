import { useState } from 'react';
import { Link } from 'react-router-dom';
import CartaoIndicador from '../../components/CartaoIndicador';
import { useApiResource } from '../../services/useApiResource';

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

const atalhos = [
  { to: '/admin/alertas', icone: 'bi-bell', titulo: 'Alertas', texto: 'Todos os alertas e seus prazos' },
  { to: '/admin/escolas', icone: 'bi-building', titulo: 'Escolas', texto: 'Relatórios e perfil de cada escola' },
  { to: '/admin/usuarios', icone: 'bi-people', titulo: 'Usuários', texto: 'Perfis, contatos e escola vinculada' },
  { to: '/admin/contas', icone: 'bi-person-gear', titulo: 'Contas', texto: 'Editar, redefinir e desativar acessos' },
];

export default function PainelRede() {
  const { data: alertas, loading: carregandoAlertas, error: erroAlertas } = useApiResource('/alerts', 'alertas');
  const { data: escolas, loading: carregandoEscolas, error: erroEscolas } = useApiResource('/schools', 'escolas');
  const { data: usuarios, loading: carregandoUsuarios, error: erroUsuarios } = useApiResource('/users', 'usuarios');
  const { data: intervencoes, loading: carregandoIntervencoes, error: erroIntervencoes } = useApiResource('/interventions', 'intervencoes');
  const [erroRelatorio, setErroRelatorio] = useState('');
  const emAberto = alertas.filter((alerta) => ['new', 'in_progress', 'overdue'].includes(alerta.status));
  const aResponder = alertas.filter((alerta) => ['new', 'in_progress'].includes(alerta.status));
  const atrasados = alertas.filter((alerta) => alerta.status === 'overdue');
  const indicadores = {
    alertasAbertos: carregandoAlertas ? '—' : emAberto.length,
    alertasTotal: carregandoAlertas ? '—' : alertas.length,
    escolasAResponder: carregandoAlertas ? '—' : new Set(aResponder.map((alerta) => alerta.school_name)).size,
    escolasEmAtraso: carregandoAlertas ? '—' : new Set(atrasados.map((alerta) => alerta.school_name)).size,
  };

  function gerarRelatorio() {
    setErroRelatorio('');
    const janela = window.open('', '_blank');
    if (!janela) {
      setErroRelatorio('O navegador bloqueou a abertura do relatório. Permita pop-ups para este sistema e tente novamente.');
      return;
    }

    const agora = new Date();
    const status = { new: 'Novo', in_progress: 'Em acompanhamento', overdue: 'Em atraso', resolved: 'Concluído' };
    const riscos = { high: 'Alto', medium: 'Médio', low: 'Baixo' };
    const linhasEscolas = escolas.length ? escolas.map((escola) => {
      const alertasDaEscola = alertas.filter((alerta) => alerta.school_name === escola.name);
      const equipe = usuarios.filter((usuario) => usuario.school_id === escola.id);
      return `<tr><td>${escaparHtml(escola.name)}</td><td>${escaparHtml(escola.code)}</td><td>${escaparHtml(escola.student_count)}</td><td>${equipe.length}</td><td>${alertasDaEscola.filter((alerta) => ['new', 'in_progress'].includes(alerta.status)).length}</td><td>${alertasDaEscola.filter((alerta) => alerta.status === 'overdue').length}</td><td>${alertasDaEscola.length}</td></tr>`;
    }).join('') : '<tr><td colspan="7">Nenhuma escola cadastrada.</td></tr>';
    const linhasAlertas = alertas.length ? alertas.map((alerta) => `<tr><td>${escaparHtml(dataPtBr(alerta.created_at))}</td><td>${escaparHtml(alerta.school_name)}</td><td>${escaparHtml(alerta.student_name)}</td><td>${escaparHtml(alerta.class_name)}</td><td>${escaparHtml(riscos[alerta.risk_level] || '—')}</td><td>${escaparHtml(status[alerta.status] || alerta.status)}</td><td>${escaparHtml(alerta.summary)}</td></tr>`).join('') : '<tr><td colspan="7">Nenhum alerta encontrado.</td></tr>';
    const linhasIntervencoes = intervencoes.length ? intervencoes.map((item) => `<tr><td>${escaparHtml(dataPtBr(item.occurred_at || item.created_at))}</td><td>${escaparHtml(item.student_name)}</td><td>${escaparHtml(item.kind)}</td><td>${escaparHtml(item.description)}</td><td>${escaparHtml(item.outcome)}</td><td>${escaparHtml(item.created_by_name)}</td></tr>`).join('') : '<tr><td colspan="6">Nenhuma intervenção registrada.</td></tr>';
    const totalAlunos = escolas.reduce((total, escola) => total + (Number(escola.student_count) || 0), 0);
    const totalProfissionais = usuarios.filter((usuario) => usuario.school_id).length;
    const totalEmAberto = emAberto.length;

    janela.document.open();
    janela.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Relatório da rede - Âncora</title><style>
      :root{font-family:Arial,sans-serif;color:#1f2937}body{margin:0;background:#f3f5f8}.pagina{max-width:1200px;margin:32px auto;background:#fff;padding:40px;box-shadow:0 2px 12px #0001}header{display:flex;justify-content:space-between;gap:20px;border-bottom:2px solid #1d4ed8;padding-bottom:20px;margin-bottom:28px}.marca{color:#1d4ed8;font-weight:700;letter-spacing:.08em;text-transform:uppercase;font-size:12px}h1{margin:8px 0;font-size:28px}h2{font-size:18px;margin:28px 0 12px}.meta{color:#64748b;font-size:13px;line-height:1.6}.acao{border:0;border-radius:6px;padding:10px 16px;background:#1d4ed8;color:#fff;font-weight:600;cursor:pointer;align-self:flex-start}.resumo{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}.indicador{border:1px solid #e2e8f0;border-radius:8px;padding:16px}.indicador span{display:block;color:#64748b;font-size:12px}.indicador strong{display:block;font-size:24px;margin-top:6px}table{width:100%;border-collapse:collapse;font-size:12px}th,td{text-align:left;padding:9px 8px;border-bottom:1px solid #e2e8f0;vertical-align:top}th{background:#f8fafc;color:#334155}.nota{font-size:12px;color:#64748b;margin-top:28px}@media(max-width:700px){.pagina{margin:0;padding:20px}.resumo{grid-template-columns:repeat(2,1fr)}header{flex-direction:column}table{font-size:11px}}@media print{body{background:#fff}.pagina{max-width:none;margin:0;padding:0;box-shadow:none}.acao{display:none}h2{break-after:avoid}table{break-inside:auto}tr{break-inside:avoid}thead{display:table-header-group}}
      </style></head><body><main class="pagina"><header><div><div class="marca">Sistema Âncora</div><h1>Relatório consolidado da rede</h1><div class="meta">Todas as escolas cadastradas<br>Gerado em ${escaparHtml(agora.toLocaleString('pt-BR'))}</div></div><button class="acao" onclick="window.print()">Imprimir ou salvar em PDF</button></header>
      <section><h2>Resumo da rede</h2><div class="resumo"><div class="indicador"><span>Escolas</span><strong>${escolas.length}</strong></div><div class="indicador"><span>Alunos ativos cadastrados</span><strong>${totalAlunos}</strong></div><div class="indicador"><span>Profissionais vinculados</span><strong>${totalProfissionais}</strong></div><div class="indicador"><span>Alertas em aberto ou atraso</span><strong>${totalEmAberto}</strong></div></div></section>
      <section><h2>Indicadores por escola (${escolas.length})</h2><table><thead><tr><th>Escola</th><th>Código</th><th>Alunos</th><th>Profissionais</th><th>A responder</th><th>Em atraso</th><th>Total de alertas</th></tr></thead><tbody>${linhasEscolas}</tbody></table></section>
      <section><h2>Alertas de toda a rede (${alertas.length})</h2><table><thead><tr><th>Data</th><th>Escola</th><th>Aluno</th><th>Turma</th><th>Risco</th><th>Status</th><th>Resumo</th></tr></thead><tbody>${linhasAlertas}</tbody></table></section>
      <section><h2>Intervenções da rede (${intervencoes.length})</h2><table><thead><tr><th>Data</th><th>Aluno</th><th>Tipo</th><th>Descrição</th><th>Resultado</th><th>Registrado por</th></tr></thead><tbody>${linhasIntervencoes}</tbody></table></section>
      <p class="nota">Relatório preenchido automaticamente com os dados disponíveis no Âncora no momento da geração.</p></main></body></html>`);
    janela.document.close();
  }

  return (
    <>
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
        <h1 className="h2 mb-0">Painel da Rede</h1>
        <button type="button" className="btn btn-primary" onClick={gerarRelatorio} disabled={carregandoEscolas || carregandoAlertas || carregandoUsuarios || carregandoIntervencoes || Boolean(erroEscolas || erroAlertas || erroUsuarios || erroIntervencoes)}>
          <i className="bi bi-file-earmark-text me-2" aria-hidden="true"></i>
          {carregandoEscolas || carregandoAlertas || carregandoUsuarios || carregandoIntervencoes ? 'Carregando dados…' : 'Gerar relatório da rede'}
        </button>
      </div>

      {(erroAlertas || erroEscolas || erroUsuarios || erroIntervencoes) && <div className="alert alert-danger" role="alert">Não foi possível carregar todos os dados do painel. {erroAlertas || erroEscolas || erroUsuarios || erroIntervencoes}</div>}
      {erroRelatorio && <div className="alert alert-warning" role="alert">{erroRelatorio}</div>}

      <div className="row g-3 mb-5">
        <div className="col-12 col-md-6 col-xl-3">
          <CartaoIndicador
            titulo="Alertas em aberto"
            valor={indicadores.alertasAbertos}
            detalhe={`de ${indicadores.alertasTotal} no total`}
            to="/admin/alertas"
          />
        </div>

        <div className="col-12 col-md-6 col-xl-3">
          <CartaoIndicador
            titulo="Escolas com alertas a responder"
            valor={indicadores.escolasAResponder}
            detalhe="Prazo ainda em dia"
            to="/admin/escolas?alertas=a-responder"
          />
        </div>

        <div className="col-12 col-md-6 col-xl-3">
          <CartaoIndicador
            titulo="Escolas com alertas em atraso"
            valor={indicadores.escolasEmAtraso}
            detalhe="Prazo de 7 dias vencido"
            to="/admin/escolas?alertas=em-atraso"
            variante="danger"
          />
        </div>

        <div className="col-12 col-md-6 col-xl-3">
          <CartaoIndicador
            titulo="Evasão da rede"
            valor="—"
            detalhe="Aguardando integração do indicador com o modelo ML"
          />
        </div>
      </div>

      <h2 className="h5 mb-3">Acesso rápido</h2>
      <div className="row g-3">
        {atalhos.map((a) => (
          <div key={a.to} className="col-6 col-lg-3">
            <Link
              to={a.to}
              className="card h-100 border-0 shadow-sm text-decoration-none text-body text-center p-3 cartao-clicavel"
            >
              <i className={`bi ${a.icone} display-5 text-primary`} aria-hidden="true"></i>
              <div className="fw-bold mt-2">{a.titulo}</div>
              <div className="small text-body-secondary">{a.texto}</div>
            </Link>
          </div>
        ))}
      </div>
    </>
  );
}
