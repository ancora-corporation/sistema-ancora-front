
import { useState } from "react";
import { Link } from 'react-router-dom';
import { Auth } from '../../services/auth';
import { apiRequest } from '../../services/api';
import { useApiResource } from '../../services/useApiResource';
import { exibirTurno } from '../../services/formatters';

const bairrosRecifeExemplo = ['Água Fria', 'Afogados', 'Bairro do Recife', 'Boa Viagem', 'Boa Vista', 'Casa Amarela', 'Ibura', 'Pina', 'Santo Amaro', 'Várzea'];

function Alunos() {
  const usuario = Auth.usuarioAtual();
  const caminhoPainel = usuario?.nivel === 2 ? '/painel-escola' : '/painel-alunos';
  const { data: registros, loading, error, refresh } = useApiResource('/students', 'alunos');
  const [cadastroAberto, setCadastroAberto] = useState(false);
  const [novoAluno, setNovoAluno] = useState({ name: '', birthDate: '', district: '', familyIncome: '' });
  const [erroCadastro, setErroCadastro] = useState('');
  const [mensagemCadastro, setMensagemCadastro] = useState('');
  const alunosApi = error ? [] : registros.map((aluno) => ({
    id: aluno.id,
    nome: aluno.name,
    matricula: String(aluno.enrollment ?? ''),
    ano: aluno.grade_levels,
    turma: aluno.class_names,
    turno: (aluno.shifts || '').split(', ').map(exibirTurno).join(', '),
    alerta: ({ high: 'Alto', medium: 'Médio', low: 'Baixo' })[aluno.latest_risk_level] || 'Não definido',
  }));
  const obterOpcoes = (valores) => [...new Set(valores.flatMap((valor) => (valor || '').split(', ').filter(Boolean)))]
    .filter((valor) => valor !== '—')
    .sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true }));
  const opcoesAno = obterOpcoes(alunosApi.map((aluno) => aluno.ano));
  const opcoesTurma = obterOpcoes(alunosApi.map((aluno) => aluno.turma));
  const opcoesTurno = obterOpcoes(alunosApi.map((aluno) => aluno.turno));
  const opcoesAlerta = [...new Set(alunosApi.map((aluno) => aluno.alerta))]
    .sort((a, b) => a.localeCompare(b, 'pt-BR'));

  async function cadastrarAluno(event) {
    event.preventDefault();
    setErroCadastro('');
    setMensagemCadastro('');
    try {
      await apiRequest('/students', {
        method: 'POST',
        body: JSON.stringify({ name: novoAluno.name.trim(), birthDate: novoAluno.birthDate || undefined, district: novoAluno.district.trim(), familyIncome: Number(novoAluno.familyIncome) }),
      });
      setNovoAluno({ name: '', birthDate: '', district: '', familyIncome: '' });
      setCadastroAberto(false);
      setMensagemCadastro('Aluno cadastrado com sucesso. A matrícula foi gerada automaticamente.');
      await refresh();
    } catch (requestError) {
      setErroCadastro(requestError.message);
    }
  }

  // Estados que guardam os valores digitados e selecionados.
  const [pesquisa, setPesquisa] = useState("");
  const [anoSelecionado, setAnoSelecionado] = useState("");
  const [turmaSelecionada, setTurmaSelecionada] = useState("");
  const [turnoSelecionado, setTurnoSelecionado] = useState("");
  const [alertaSelecionado, setAlertaSelecionado] = useState("");

  // Filtra a lista de acordo com a pesquisa e os filtros escolhidos.
  const alunosFiltrados = alunosApi.filter((aluno) => {
    const termo = pesquisa.toLowerCase().trim();

    const correspondePesquisa =
      aluno.nome.toLowerCase().includes(termo) ||
      String(aluno.matricula).toLowerCase().includes(termo);

    const correspondeAno =
      anoSelecionado === "" || (aluno.ano || '').split(', ').includes(anoSelecionado);

    const correspondeTurma =
      turmaSelecionada === "" || (aluno.turma || '').split(', ').includes(turmaSelecionada);

    const correspondeTurno =
      turnoSelecionado === "" || (aluno.turno || '').split(', ').includes(turnoSelecionado);

    const correspondeAlerta =
      alertaSelecionado === "" || aluno.alerta === alertaSelecionado;

    return (
      correspondePesquisa &&
      correspondeAno &&
      correspondeTurma &&
      correspondeTurno &&
      correspondeAlerta
    );
  });

  // Limpa a pesquisa e todos os filtros.
  function limparFiltros() {
    setPesquisa("");
    setAnoSelecionado("");
    setTurmaSelecionada("");
    setTurnoSelecionado("");
    setAlertaSelecionado("");
  }

  return (
    <main className="container py-4">
      {/* Cabeçalho da página */}
      <header className="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-3 mb-4">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 flex-grow-1">
          <div>
            <h1 className="fw-bold mb-2">Alunos</h1>
            <p className="text-secondary mb-0">Consulte e localize os alunos da escola.</p>
          </div>
          {usuario?.nivel === 2 && (
            <button type="button" className="btn btn-primary" aria-expanded={cadastroAberto} onClick={() => { setCadastroAberto((aberto) => !aberto); setErroCadastro(''); }}>
              <i className={`bi ${cadastroAberto ? 'bi-x-lg' : 'bi-person-plus'} me-2`} aria-hidden="true" />
              {cadastroAberto ? 'Cancelar' : 'Cadastrar aluno'}
            </button>
          )}
        </div>
        {(usuario?.nivel === 1 || usuario?.nivel === 2) && (
          <Link to={caminhoPainel} className="btn btn-outline-primary align-self-start align-self-md-auto">
            <i className="bi bi-arrow-left me-2" aria-hidden="true" />Voltar ao painel
          </Link>
        )}
      </header>
      {erroCadastro && <div className="alert alert-danger" role="alert">{erroCadastro}</div>}
      {mensagemCadastro && <div className="alert alert-success" role="status">{mensagemCadastro}</div>}
      {cadastroAberto && usuario?.nivel === 2 && (
        <section className="card border-0 shadow-sm mb-4" aria-labelledby="titulo-novo-aluno">
          <form className="card-body" onSubmit={cadastrarAluno}>
            <h2 id="titulo-novo-aluno" className="h5 fw-bold mb-3">Cadastrar aluno na escola</h2>
            <div className="row g-3 align-items-end">
              <div className="col-12 col-md-7">
                <label htmlFor="nome-novo-aluno" className="form-label">Nome do aluno</label>
                <input id="nome-novo-aluno" className="form-control" value={novoAluno.name} onChange={(event) => setNovoAluno({ ...novoAluno, name: event.target.value })} minLength={2} maxLength={160} required />
              </div>
              <div className="col-12 col-md-5">
                <label htmlFor="nascimento-novo-aluno" className="form-label">Data de nascimento</label>
                <input id="nascimento-novo-aluno" type="date" className="form-control" value={novoAluno.birthDate} onChange={(event) => setNovoAluno({ ...novoAluno, birthDate: event.target.value })} />
              </div>
              <div className="col-12 col-md-6">
                <label htmlFor="bairro-novo-aluno" className="form-label">Bairro onde mora</label>
                <input id="bairro-novo-aluno" className="form-control" list="bairros-recife-exemplo" placeholder="Ex.: Boa Viagem" value={novoAluno.district} onChange={(event) => setNovoAluno({ ...novoAluno, district: event.target.value })} minLength={2} maxLength={120} required />
                <datalist id="bairros-recife-exemplo">{bairrosRecifeExemplo.map((bairro) => <option key={bairro} value={bairro} />)}</datalist>
              </div>
              <div className="col-12 col-md-6">
                <label htmlFor="renda-familiar-novo-aluno" className="form-label">Renda familiar mensal (R$)</label>
                <input id="renda-familiar-novo-aluno" type="number" className="form-control" value={novoAluno.familyIncome} onChange={(event) => setNovoAluno({ ...novoAluno, familyIncome: event.target.value })} min="0" max="99999999.99" step="0.01" required />
              </div>
              <div className="col-12 d-flex flex-wrap align-items-center justify-content-between gap-2">
                <p className="form-text mb-0">Os bairros sugeridos são exemplos do Recife; o campo aceita outros bairros.</p>
                <button type="submit" className="btn btn-primary">Salvar aluno</button>
              </div>
            </div>
            <p className="form-text mb-0 mt-2">A matrícula será atribuída automaticamente pelo sistema. A renda e o bairro ficam disponíveis apenas para perfis autorizados.</p>
          </form>
        </section>
      )}
      {error && <div className="alert alert-danger" role="alert">Não foi possível carregar os alunos da API. Confira a conexão e tente novamente. {error}</div>}
      {loading && <p className="text-secondary">Carregando alunos...</p>}

      {/* Área de pesquisa */}
      <section className="card border-0 shadow-sm mb-4">
        <div className="card-body p-3 p-md-4">
          <label htmlFor="pesquisa-aluno" className="form-label fw-semibold">
            Pesquisar aluno
          </label>

          <input
            id="pesquisa-aluno"
            type="search"
            className="form-control"
            placeholder="Digite o nome ou a matrícula..."
            value={pesquisa}
            onChange={(evento) => setPesquisa(evento.target.value)}
          />

          {/* Filtros da listagem */}
          <div className="row g-3 mt-1">
            <div className="col-12 col-md-6 col-lg-3">
              <label htmlFor="filtro-ano" className="form-label">
                Ano escolar
              </label>
              <select
                id="filtro-ano"
                className="form-select"
                value={anoSelecionado}
                onChange={(evento) => setAnoSelecionado(evento.target.value)}
              >
                <option value="">Todos os anos</option>
                {opcoesAno.map((ano) => <option key={ano} value={ano}>{ano}</option>)}
              </select>
            </div>

            <div className="col-12 col-md-6 col-lg-3">
              <label htmlFor="filtro-turno" className="form-label">
                Turno
              </label>
              <select
                id="filtro-turno"
                className="form-select"
                value={turnoSelecionado}
                onChange={(evento) => setTurnoSelecionado(evento.target.value)}
              >
                <option value="">Todos os turnos</option>
                {opcoesTurno.map((turno) => <option key={turno} value={turno}>{turno}</option>)}
              </select>
            </div>

            <div className="col-12 col-md-6 col-lg-3">
              <label htmlFor="filtro-turma" className="form-label">
                Turma
              </label>
              <select
                id="filtro-turma"
                className="form-select"
                value={turmaSelecionada}
                onChange={(evento) => setTurmaSelecionada(evento.target.value)}
              >
                <option value="">Todas as turmas</option>
                {opcoesTurma.map((turma) => <option key={turma} value={turma}>{turma}</option>)}
              </select>
            </div>

            <div className="col-12 col-md-6 col-lg-3">
              <label htmlFor="filtro-alerta" className="form-label">
                Nível de alerta
              </label>
              <select
                id="filtro-alerta"
                className="form-select"
                value={alertaSelecionado}
                onChange={(evento) => setAlertaSelecionado(evento.target.value)}
              >
                <option value="">Todos os níveis</option>
                {opcoesAlerta.map((alerta) => <option key={alerta} value={alerta}>{alerta}</option>)}
              </select>
            </div>
          </div>

          <div className="d-flex justify-content-end mt-3">
            <button
              type="button"
              className="btn btn-outline-primary btn-sm"
              onClick={limparFiltros}
            >
              Limpar filtros
            </button>
          </div>
        </div>
      </section>

      {/* Tabela com os resultados da pesquisa */}
      <section className="card border-0 shadow-sm">
        <div className="card-body p-3 p-md-4">
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
            <h2 className="h5 fw-bold mb-0">Lista de alunos</h2>

            <span className="text-secondary small">
              {alunosFiltrados.length} resultado(s)
            </span>
          </div>

          {/* A tabela permite rolagem horizontal em telas pequenas. */}
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th scope="col">Nome</th>
                  <th scope="col">Matrícula</th>
                  <th scope="col">Ano</th>
                  <th scope="col">Turma</th>
                  <th scope="col">Turno</th>
                  <th scope="col">Nível de alerta</th>
                  <th scope="col">Ações</th>
                </tr>
              </thead>

              <tbody>
                {alunosFiltrados.length > 0 ? (
                  alunosFiltrados.map((aluno) => (
                    <tr key={aluno.id}>
                      <td>{aluno.nome}</td>
                      <td>{aluno.matricula}</td>
                      <td>{aluno.ano}</td>
                      <td>{aluno.turma}</td>
                      <td>{aluno.turno}</td>
                      <td>{aluno.alerta}</td>
                      <td>
                        <Link to={`/alunos/${aluno.id}`} className="btn btn-sm btn-outline-primary">Detalhes</Link>

                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="7" className="text-center py-4 text-secondary">
                      {loading ? 'Carregando alunos...' : error ? 'A lista não está disponível no momento.' : 'Nenhum aluno encontrado com os critérios informados.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

        </div>
      </section>
    </main>
  );
}

export default Alunos;
