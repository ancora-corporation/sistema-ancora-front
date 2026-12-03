import { useApiResource } from '../../services/useApiResource';
import { parseDateOnly } from '../../services/dateOnly';

const operacoes = { insercao: 'Incluiu', alteracao: 'Alterou', exclusao: 'Removeu' };
const situacoes = { presente: 'Presente', ausente: 'Ausente', falta_justificada: 'Falta justificada' };

function exibirMudanca(evento) {
  if (evento.record_type === 'nota') {
    const anterior = evento.old_value?.value;
    const atual = evento.new_value?.value;
    const formatar = (valor) => valor == null ? '—' : Number(valor).toLocaleString('pt-BR');
    return `Nota: ${formatar(anterior)} → ${formatar(atual)}`;
  }
  const anterior = evento.old_value?.status;
  const atual = evento.new_value?.status;
  const descricao = `${situacoes[anterior] || '—'} → ${situacoes[atual] || '—'}`;
  const observacaoAnterior = evento.old_value?.note;
  const observacao = evento.new_value?.note;
  const mudancaObservacao = observacaoAnterior !== observacao
    ? ` · Observação: ${observacaoAnterior || '—'} → ${observacao || '—'}`
    : '';
  return `${descricao}${mudancaObservacao}`;
}

export default function AuditoriaAcademica({ alunoId }) {
  const { data: historico, loading, error } = useApiResource(`/students/${alunoId}/auditoria-academica`, 'historico');

  return (
    <section className="card shadow-sm border-0 mb-4">
      <div className="card-body p-4">
        <h2 className="h4 fw-bold mb-3">Alterações em notas e frequência</h2>
        <p className="text-secondary">Registro de quem incluiu, alterou ou removeu informações acadêmicas.</p>
        {error && <div className="alert alert-danger" role="alert">Não foi possível carregar o histórico de alterações: {error}</div>}
        {loading ? <p className="text-secondary mb-0">Carregando alterações...</p> : error ? null : historico.length === 0 ? (
          <div className="alert alert-light border mb-0" role="status">Ainda não há alterações acadêmicas registradas.</div>
        ) : (
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead><tr><th>Data</th><th>Responsável</th><th>Registro</th><th>Turma</th><th>Alteração</th></tr></thead>
              <tbody>{historico.map((evento) => (
                <tr key={evento.id}>
                  <td>{new Date(evento.changed_at).toLocaleString('pt-BR')}</td>
                  <td>{evento.user_name}</td>
                  <td>{evento.record_type === 'nota' ? `${evento.assessment} · ${evento.period}` : `Frequência · ${parseDateOnly(evento.lesson_date)?.toLocaleDateString('pt-BR') || '—'}`}</td>
                  <td>{evento.class_name}</td>
                  <td>{operacoes[evento.operation] || evento.operation}: {exibirMudanca(evento)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
