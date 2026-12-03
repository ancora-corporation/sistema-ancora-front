const turnos = {
  manha: 'Manhã',
  morning: 'Manhã',
  tarde: 'Tarde',
  afternoon: 'Tarde',
  noite: 'Noite',
  evening: 'Noite',
};

export function exibirTurno(turno) {
  const chave = String(turno ?? '').trim().toLocaleLowerCase('pt-BR');
  return turnos[chave] || turno;
}

export function exibirTurmaComTurno(turma) {
  if (!turma) return '—';

  return String(turma)
    .replace(/\bmanha\b/gi, 'Manhã')
    .replace(/\bmorning\b/gi, 'Manhã')
    .replace(/\bafternoon\b/gi, 'Tarde')
    .replace(/\bevening\b/gi, 'Noite');
}
