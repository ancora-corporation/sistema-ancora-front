import { useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { apiRequest } from '../../services/api';
import { Auth } from '../../services/auth';
import { useApiResource } from '../../services/useApiResource';

const PERFIL = {
  social: 'Assistência social',
  director: 'Direção',
  admin: 'Administrador',
  teacher: 'Professor',
};

const formularioVazio = {
  nome: '',
  email: '',
  telefone: '',
  matricula: '',
  role: '',
  escolaId: '',
};

export default function EditarUsuarioRede() {
  const { id } = useParams();
  return <FormularioEditarUsuario key={id} id={id} />;
}

function FormularioEditarUsuario({ id }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { data: usuarios, loading, error } = useApiResource('/users', 'usuarios');
  const { data: escolas, loading: carregandoEscolas, error: erroEscolas } = useApiResource('/schools', 'escolas');
  const usuario = useMemo(() => usuarios.find((item) => item.id === id), [id, usuarios]);
  const valoresOriginais = useMemo(() => usuario ? {
    nome: usuario.name || '',
    email: usuario.email || '',
    telefone: usuario.phone || '',
    matricula: usuario.registry_number || '',
    role: usuario.role || '',
    escolaId: usuario.school_id || '',
  } : formularioVazio, [usuario]);
  const [alteracoesFormulario, setAlteracoesFormulario] = useState({});
  const formulario = { ...valoresOriginais, ...alteracoesFormulario };
  const [erroAcao, setErroAcao] = useState('');
  const [mensagem, setMensagem] = useState('');
  const [salvando, setSalvando] = useState(false);
  const retorno = location.state?.retorno || '/admin/usuarios';
  const ehPropriaConta = usuario?.id === Auth.usuarioAtual()?.id;

  async function salvar(event) {
    event.preventDefault();
    if (!usuario || ehPropriaConta) return;
    setErroAcao('');
    setMensagem('');
    setSalvando(true);
    try {
      await apiRequest(`/users/${usuario.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          nome: formulario.nome,
          email: formulario.email,
          telefone: formulario.telefone || null,
          matricula: formulario.matricula || null,
          role: formulario.role,
          escolaId: formulario.role === 'admin' ? null : formulario.escolaId || null,
        }),
      });
      setMensagem('Cadastro atualizado com sucesso.');
    } catch (requestError) {
      setErroAcao(requestError.message);
    } finally {
      setSalvando(false);
    }
  }

  function voltar() {
    navigate(retorno);
  }

  return (
    <>
      <header className="d-flex flex-wrap justify-content-between align-items-start gap-3 mb-4">
        <div>
          <p className="text-secondary mb-1"><Link to={retorno}>Usuários</Link> / Editar cadastro</p>
          <h1 className="h2 fw-bold mb-1">Editar cadastro</h1>
          <p className="text-secondary mb-0">Atualize os dados de acesso e o vínculo do usuário.</p>
        </div>
        <button type="button" className="btn btn-outline-primary" onClick={voltar}>
          <i className="bi bi-arrow-left me-2" aria-hidden="true" />Voltar à lista
        </button>
      </header>

      {error && <div className="alert alert-danger" role="alert">{error}</div>}
      {erroEscolas && <div className="alert alert-danger" role="alert">Não foi possível carregar as escolas: {erroEscolas}</div>}
      {erroAcao && <div className="alert alert-danger" role="alert">{erroAcao}</div>}
      {mensagem && <div className="alert alert-success" role="status">{mensagem}</div>}

      {loading ? (
        <div className="card border-0 shadow-sm"><div className="card-body text-secondary" role="status">Carregando cadastro...</div></div>
      ) : !usuario ? (
        <div className="alert alert-warning" role="status">Usuário não encontrado ou sem acesso à rede.</div>
      ) : ehPropriaConta ? (
        <div className="alert alert-info" role="status">Esta página é destinada à edição de outros usuários. Para alterar sua conta, use “Minha conta”.</div>
      ) : (
        <section className="card border-0 shadow-sm" aria-labelledby="titulo-dados-usuario">
          <form className="card-body p-4" onSubmit={salvar}>
            <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-4">
              <div>
                <h2 id="titulo-dados-usuario" className="h5 fw-bold mb-1">Dados do usuário</h2>
                <p className="small text-secondary mb-0">Perfil: {PERFIL[usuario.role] || 'Não definido'} · {usuario.is_active ? 'Conta ativa' : 'Conta inativa'}</p>
              </div>
            </div>

            <div className="row g-3">
              <div className="col-12 col-md-6">
                <label className="form-label" htmlFor="editar-nome">Nome</label>
                <input id="editar-nome" className="form-control" autoComplete="name" minLength={2} maxLength={120} required value={formulario.nome} onChange={(event) => setAlteracoesFormulario({ ...formulario, nome: event.target.value })} />
              </div>
              <div className="col-12 col-md-6">
                <label className="form-label" htmlFor="editar-email">E-mail</label>
                <input id="editar-email" type="email" className="form-control" autoComplete="email" required value={formulario.email} onChange={(event) => setAlteracoesFormulario({ ...formulario, email: event.target.value })} />
              </div>
              <div className="col-12 col-md-6">
                <label className="form-label" htmlFor="editar-telefone">Telefone</label>
                <input id="editar-telefone" type="tel" className="form-control" autoComplete="tel" maxLength={30} value={formulario.telefone} onChange={(event) => setAlteracoesFormulario({ ...formulario, telefone: event.target.value })} />
              </div>
              <div className="col-12 col-md-6">
                <label className="form-label" htmlFor="editar-perfil">Perfil de acesso</label>
                {usuario.role ? (
                  <input id="editar-perfil" className="form-control" value={PERFIL[usuario.role] || 'Não definido'} disabled readOnly />
                ) : (
                  <select id="editar-perfil" className="form-select" required value={formulario.role} onChange={(event) => setAlteracoesFormulario({ ...formulario, role: event.target.value, escolaId: event.target.value === 'admin' ? '' : formulario.escolaId })}>
                    <option value="">Selecione o perfil</option>
                    <option value="admin">Administrador</option>
                    <option value="director">Direção</option>
                    <option value="social">Assistência social</option>
                    <option value="teacher">Professor</option>
                  </select>
                )}
                {usuario.role && <div className="form-text">O perfil de uma conta já configurada não pode ser trocado por esta tela.</div>}
              </div>

              {formulario.role !== 'admin' && (
                <div className="col-12 col-md-6">
                  <label className="form-label" htmlFor="editar-escola">Escola vinculada</label>
                  <select id="editar-escola" className="form-select" required value={formulario.escolaId} onChange={(event) => setAlteracoesFormulario({ ...formulario, escolaId: event.target.value })} disabled={carregandoEscolas || Boolean(erroEscolas) || !escolas.length || (usuario.role === 'teacher' && usuario.has_lotacoes)}>
                    <option value="">Selecione a escola</option>
                    {escolas.map((escola) => <option key={escola.id} value={escola.id}>{escola.name}</option>)}
                  </select>
                  {usuario.role === 'teacher' && usuario.has_lotacoes && <div className="form-text">A escola de um professor com vínculo de turma não pode ser alterada.</div>}
                </div>
              )}

              {(formulario.role === 'teacher' || formulario.role === 'social') && (
                <div className="col-12 col-md-6">
                  <label className="form-label" htmlFor="editar-matricula">Matrícula / registro profissional</label>
                  <input id="editar-matricula" className="form-control" maxLength={40} value={formulario.matricula} onChange={(event) => setAlteracoesFormulario({ ...formulario, matricula: event.target.value })} />
                </div>
              )}
            </div>

            <div className="d-flex flex-wrap justify-content-end gap-2 mt-4">
              <button type="button" className="btn btn-outline-secondary" onClick={voltar} disabled={salvando}>Cancelar</button>
              <button type="submit" className="btn btn-primary" disabled={salvando || (formulario.role !== 'admin' && (carregandoEscolas || Boolean(erroEscolas) || !escolas.length))}>
                {salvando ? 'Salvando...' : 'Salvar alterações'}
              </button>
            </div>
          </form>
        </section>
      )}
    </>
  );
}
