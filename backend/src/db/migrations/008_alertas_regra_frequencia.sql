ALTER TABLE ALERTA DROP CONSTRAINT IF EXISTS alerta_origem_check;
ALTER TABLE ALERTA ADD CONSTRAINT alerta_origem_check
  CHECK (origem IN ('manual', 'modelo_ml', 'regra_sistema'));

CREATE UNIQUE INDEX indice_alerta_regra_frequencia_aberto
  ON ALERTA (aluno_id)
  WHERE tipo = 'frequencia'
    AND origem = 'regra_sistema'
    AND situacao IN ('novo', 'em_acompanhamento');
