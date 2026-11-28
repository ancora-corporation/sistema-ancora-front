import { Router } from 'express';
import { z } from 'zod';
import { pool, inTransaction } from '../db/pool.js';
import { authenticate, allowRoles } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

const router = Router();
const assessments = ['Avaliação 1', 'Avaliação 2', 'Avaliação 3', 'Avaliação 4'];
const gradeQuerySchema = z.object({ query: z.object({ classId: z.uuid().optional(), lotacaoId: z.uuid().optional() }).refine(({ classId, lotacaoId }) => classId || lotacaoId, 'Informe classId ou lotacaoId.') });
const assessmentSchema = z.enum(assessments);
const saveSchema = z.object({ body: z.object({ classId: z.uuid(), lotacaoId: z.uuid(), studentId: z.uuid(), assessment: assessmentSchema, period: z.string().trim().min(1).max(40), value: z.coerce.number().min(0).max(10) }) });
const deleteSchema = z.object({ body: z.object({ classId: z.uuid(), lotacaoId: z.uuid(), studentId: z.uuid(), assessment: assessmentSchema, period: z.string().trim().min(1).max(40) }) });
router.use(authenticate);

router.get('/', async (req, res) => {
  const parsed = gradeQuerySchema.safeParse({ query: req.query });
  if (!parsed.success) return res.status(400).json({ error: 'Informe classId ou lotacaoId válidos.' });
  const { classId, lotacaoId } = parsed.data.query;
  if (req.user.role === 'teacher' && !lotacaoId) return res.status(400).json({ error: 'Selecione a disciplina/lotação.' });
  const { rows } = await pool.query(
    `SELECT n.id, n.turma_id AS class_id, n.aluno_id AS student_id,
       a.nome_aluno AS student_name, d.nome AS subject, n.id_lotacao AS lotacao_id, n.avaliacao AS assessment,
       n.periodo AS period, n.valor AS value, n.atualizacao AS updated_at,
       ROUND(AVG(n.valor) FILTER (WHERE n.avaliacao = ANY($6::text[])) OVER (
         PARTITION BY n.turma_id, n.aluno_id, n.disciplina, n.periodo
       ), 2) AS average,
       COUNT(*) FILTER (WHERE n.avaliacao = ANY($6::text[])) OVER (
         PARTITION BY n.turma_id, n.aluno_id, n.disciplina, n.periodo
       )::int AS assessment_count,
       CASE WHEN COUNT(*) FILTER (WHERE n.avaliacao = ANY($6::text[])) OVER (
         PARTITION BY n.turma_id, n.aluno_id, n.disciplina, n.periodo
       ) = 4 THEN ROUND(AVG(n.valor) FILTER (WHERE n.avaliacao = ANY($6::text[])) OVER (
         PARTITION BY n.turma_id, n.aluno_id, n.disciplina, n.periodo
       ), 2) END AS final_average
     FROM NOTA n JOIN ALUNO a ON a.id = n.aluno_id JOIN TURMA t ON t.id = n.turma_id
     LEFT JOIN LOTACAO l ON l.id = n.id_lotacao
     LEFT JOIN DISCIPLINA d ON d.id = l.id_disciplina
     WHERE ($1::uuid IS NULL OR t.id = $1) AND ($5::uuid IS NULL OR n.id_lotacao = $5)
       AND ($2 = 'admin' OR t.escola_id = $3)
       AND ($2 <> 'teacher' OR (l.id_professor = $4 AND l.ativa))
    ORDER BY a.nome_aluno, n.periodo, n.avaliacao`, [classId || null, req.user.role, req.user.schoolId, req.user.id, lotacaoId || null, assessments],
  );
  res.json({ notas: rows });
});

router.put('/', allowRoles('teacher'), validate(saveSchema), async (req, res) => {
  const grade = req.validated.body;
  const saved = await inTransaction(async (client) => {
    const { rows: [authorized] } = await client.query(
      `SELECT t.id AS class_id, at.aluno_id AS student_id, l.id AS lotacao_id, d.nome AS subject
       FROM TURMA t JOIN ALUNO_TURMA at ON at.turma_id = t.id AND at.data_saida IS NULL
       JOIN LOTACAO l ON l.id_turma = t.id AND l.id = $2 AND l.id_professor = $3 AND l.ativa AND l.ano_letivo = t.ano_letivo
       JOIN DISCIPLINA d ON d.id = l.id_disciplina
       WHERE t.id = $1 AND at.aluno_id = $4 AND t.status_turma AND $5 = t.ano_letivo::text
       FOR UPDATE OF t, at, l`,
      [grade.classId, grade.lotacaoId, req.user.id, grade.studentId, grade.period],
    );
    if (!authorized) return null;
    const { rows: [previous] } = await client.query(
      `SELECT id, valor, id_lotacao FROM NOTA
       WHERE turma_id = $1 AND aluno_id = $2 AND disciplina = $3 AND avaliacao = $4 AND periodo = $5
       FOR UPDATE`,
      [grade.classId, grade.studentId, authorized.subject, grade.assessment, grade.period],
    );
    const { rows: [result] } = await client.query(
      `INSERT INTO NOTA (turma_id, aluno_id, id_lotacao, disciplina, avaliacao, periodo, valor, registrada_por)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (turma_id, aluno_id, disciplina, avaliacao, periodo)
       DO UPDATE SET valor = EXCLUDED.valor, id_lotacao = EXCLUDED.id_lotacao,
         disciplina = EXCLUDED.disciplina, atualizacao = NOW()
       RETURNING id, turma_id AS class_id, aluno_id AS student_id, disciplina AS subject,
         id_lotacao AS lotacao_id, avaliacao AS assessment, periodo AS period, valor AS value`,
      [grade.classId, grade.studentId, grade.lotacaoId, authorized.subject, grade.assessment, grade.period, grade.value, req.user.id],
    );
    const oldValue = previous ? { value: Number(previous.valor), lotacao_id: previous.id_lotacao } : null;
    const newValue = { value: Number(result.value), lotacao_id: result.lotacao_id };
    if (!previous || JSON.stringify(oldValue) !== JSON.stringify(newValue)) {
      await client.query(
        `INSERT INTO AUDITORIA_ACADEMICA
         (aluno_id, turma_id, usuario_id, tipo_registro, operacao, nota_id, avaliacao, periodo, valor_anterior, valor_novo)
         VALUES ($1, $2, $3, 'nota', $4, $5, $6, $7, $8::jsonb, $9::jsonb)`,
        [grade.studentId, grade.classId, req.user.id, previous ? 'alteracao' : 'insercao', result.id, grade.assessment, grade.period,
          oldValue == null ? null : JSON.stringify(oldValue), JSON.stringify(newValue)],
      );
    }
    return result;
  });
  if (!saved) return res.status(403).json({ error: 'Turma, disciplina ou aluno não vinculado ao seu perfil.' });
  res.json({ nota: saved });
});

router.delete('/', allowRoles('teacher'), validate(deleteSchema), async (req, res) => {
  const { classId, lotacaoId, studentId, assessment, period } = req.validated.body;
  const removida = await inTransaction(async (client) => {
    const { rows: [previous] } = await client.query(
      `SELECT n.id, n.disciplina, n.avaliacao, n.periodo, n.valor, n.id_lotacao
       FROM NOTA n JOIN LOTACAO l ON l.id = n.id_lotacao
       JOIN TURMA t ON t.id = n.turma_id
       JOIN ALUNO_TURMA at ON at.turma_id = t.id AND at.aluno_id = n.aluno_id AND at.data_saida IS NULL
       WHERE n.turma_id = $1 AND n.id_lotacao = $2 AND l.id_professor = $3 AND l.ativa
         AND n.aluno_id = $4 AND n.avaliacao = $5 AND n.periodo = $6
         AND t.status_turma AND t.ano_letivo::text = n.periodo
       FOR UPDATE OF n`,
      [classId, lotacaoId, req.user.id, studentId, assessment, period],
    );
    if (!previous) return false;
    await client.query('DELETE FROM NOTA WHERE id = $1', [previous.id]);
    await client.query(
      `INSERT INTO AUDITORIA_ACADEMICA
       (aluno_id, turma_id, usuario_id, tipo_registro, operacao, nota_id, avaliacao, periodo, valor_anterior, valor_novo)
       VALUES ($1, $2, $3, 'nota', 'exclusao', $4, $5, $6, $7::jsonb, NULL)`,
      [studentId, classId, req.user.id, previous.id, previous.avaliacao, previous.periodo,
        JSON.stringify({ value: Number(previous.valor), lotacao_id: previous.id_lotacao })],
    );
    return true;
  });
  res.json({ removida });
});

export default router;
