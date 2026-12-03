import { Link, useSearchParams } from 'react-router-dom';
import { useMemo } from 'react';
import { Auth } from '../../services/auth';
import { useApiResource } from '../../services/useApiResource';

const NIVEIS_ACESSO = {
  1: { rotulo: 'Nível 1 - Assistência social', classe: 'text-bg-info' },
  2: { rotulo: 'Nível 2 - Direção', classe: 'text-bg-primary' },
  3: { rotulo: 'Nível 3 - Administrador', classe: 'text-bg-dark' },
  4: { rotulo: 'Nível 4 - Professor', classe: 'text-bg-success' },
};

// Ignora maiúsculas e acentos: "usuario" encontra "Usuário".
function normalizar(texto) {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export default function UsuariosRede() {
  const { data: apiUsuarios, loading, error } = useApiResource('/users', 'usuarios');
  const usuarioAtual = Auth.usuarioAtual();
  const usuarios = useMemo(() => apiUsuarios.map((usuario) => ({
    id: usuario.id,
    nome: usuario.name,
    matricula: usuario.registry_number || '—',
    email: usuario.email,
    telefone: usuario.phone || '—',
    nivel: ({ social: 1, director: 2, admin: 3, teacher: 4 })[usuario.role],
    escolaId: usuario.school_id,
    escola: usuario.school_name,
  })), [apiUsuarios]);
  const contasSemPerfil = usuarios.filter((usuario) => !NIVEIS_ACESSO[usuario.nivel]).length;
  const escolas = [...new Set(usuarios.map((usuario) => usuario.escola).filter(Boolean))];
  const [params, setParams] = useSearchParams();
  const filtros = {
    nome: params.get('nome') || '',
    matricula: params.get('matricula') || '',
    escola: params.get('escola') || '',
  };

  function alterarFiltro(campo, valor) {
    const novos = new URLSearchParams(params);
    if (valor) novos.set(campo, valor);
    else novos.delete(campo);
    setParams(novos, { replace: true });
  }

  const temFiltro = Object.values(filtros).some(Boolean);
  const visiveis = usuarios.filter((usuario) =>
    (!filtros.nome || normalizar(usuario.nome || '').includes(normalizar(filtros.nome.trim()))) &&
    (!filtros.matricula || normalizar(usuario.matricula).includes(normalizar(filtros.matricula.trim()))) &&
    (!filtros.escola || usuario.escola === filtros.escola));
  const retorno = `/admin/usuarios${params.toString() ? `?${params.toString()}` : ''}`;

  return (
    <>
      <div className="mb-4">
        <h1 className="h2 mb-1">Usuários</h1>
        <p className="text-body-secondary mb-0">Perfis das pessoas com acesso ao sistema.</p>
      </div>

      {error && <div className="alert alert-danger" role="alert">{error}</div>}
      {contasSemPerfil > 0 && (
        <div className="alert alert-warning" role="status">
          {contasSemPerfil === 1 ? 'Há uma conta' : `Há ${contasSemPerfil} contas`} sem perfil de acesso definido. Revise o cadastro antes de atribuir permissões.
        </div>
      )}

      <div className="card border-0 shadow-sm mb-4">
        <div className="card-body">
          <div className="row g-3">
            <div className="col-12 col-md-4">
              <label htmlFor="f-nome" className="form-label small mb-1">Nome</label>
              <input id="f-nome" type="text" className="form-control" placeholder="Buscar por nome" value={filtros.nome} onChange={(event) => alterarFiltro('nome', event.target.value)} />
            </div>
            <div className="col-12 col-md-3">
              <label htmlFor="f-matricula" className="form-label small mb-1">Matrícula</label>
              <input id="f-matricula" type="text" className="form-control" placeholder="Ex.: F-0002" value={filtros.matricula} onChange={(event) => alterarFiltro('matricula', event.target.value)} />
            </div>
            <div className="col-12 col-md-5">
              <label htmlFor="f-escola" className="form-label small mb-1">Escola</label>
              <select id="f-escola" className="form-select" value={filtros.escola} onChange={(event) => alterarFiltro('escola', event.target.value)}>
                <option value="">Todas</option>
                {escolas.map((nome) => <option key={nome} value={nome}>{nome}</option>)}
              </select>
            </div>
          </div>
          {temFiltro && <button type="button" className="btn btn-link px-0 mt-3" onClick={() => setParams({}, { replace: true })}>Limpar filtros</button>}
        </div>
      </div>

      <p className="small text-body-secondary" aria-live="polite">
        {loading ? 'Carregando usuários...' : `Mostrando ${visiveis.length} de ${usuarios.length} usuários`}
      </p>

      <div className="card border-0 shadow-sm">
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead>
              <tr>
                <th scope="col">Nome</th>
                <th scope="col">Matrícula</th>
                <th scope="col">Contato</th>
                <th scope="col">Escola vinculada</th>
                <th scope="col">Nível de acesso</th>
                <th scope="col" className="text-end">Ação</th>
              </tr>
            </thead>
            <tbody aria-busy={loading}>
              {loading && <tr><td colSpan={6} className="text-center text-body-secondary py-4">Carregando usuários...</td></tr>}
              {!loading && visiveis.length === 0 && (
                <tr><td colSpan={6} className="text-center text-body-secondary py-4">Nenhum usuário encontrado com esses filtros.</td></tr>
              )}
              {!loading && visiveis.map((usuario) => (
                <tr key={usuario.id}>
                  <td className="fw-bold">{usuario.nome}</td>
                  <td>{usuario.matricula}</td>
                  <td>
                    <div><a href={`mailto:${usuario.email}`}>{usuario.email}</a></div>
                    <div className="small text-body-secondary">{usuario.telefone}</div>
                  </td>
                  <td>
                    {usuario.escola ? <Link to={`/admin/escolas/${usuario.escolaId}`}>{usuario.escola}</Link> : <span className="text-body-secondary">Toda a rede</span>}
                  </td>
                  <td>
                    <span className={`badge ${NIVEIS_ACESSO[usuario.nivel]?.classe || 'text-bg-secondary'}`}>
                      {NIVEIS_ACESSO[usuario.nivel]?.rotulo || 'Perfil não definido'}
                    </span>
                  </td>
                  <td className="text-end">
                    {usuario.id === usuarioAtual?.id ? (
                      <span className="small text-body-secondary">Sua conta</span>
                    ) : (
                      <Link className="btn btn-outline-primary btn-sm" to={`/admin/usuarios/${usuario.id}/editar`} state={{ retorno }} aria-label={`Editar cadastro de ${usuario.nome}`}>
                        <i className="bi bi-pencil-square me-1" aria-hidden="true" />Editar
                      </Link>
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
