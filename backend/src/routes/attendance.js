import { Router } from 'express';
import { z } from 'zod';
import { pool, inTransaction } from '../db/pool.js';
import { authenticate, allowRoles } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

const router = Router();
const date = z.iso.date();
const attendanceQuerySchema = z.object({ query: z.object({ classId: z.uuid(), lessonDate: date, lotacaoId: z.uuid().optional() }) });
const saveSchema = z.object({ body: z.object({ classId: z.uuid(), lotacaoId: z.uuid(), lessonDate: date, records: z.array(z.object({ studentId: z.uuid(), status: z.enum(['present', 'absent', 'excused']), note: z.string().max(500).optional() })).min(1).max(100) }) });
const statusToDatabase = { present: 'presente', absent: 'ausente', excused: 'falta_justificada' };
router.use(authenticate);

router.get('/', validate(attendanceQuerySchema), async (req, res) => {
  const { classId, lessonDate, lotacaoId } = req.validated.query;
  if (req.user.role === 'teacher' && !lotacaoId) return res.status(400).json({ error: 'Selecione a disciplina/lotação da aula.' });
  const { rows } = await pool.query(
    `SELECT c.id AS session_id, c.data_aula AS lesson_date, rc.aluno_id AS student_id,
       a.nome_aluno AS student_name,
       CASE rc.situacao WHEN 'presente' THEN 'present' WHEN 'ausente' THEN 'absent' WHEN 'falta_justificada' THEN 'excused' END AS status,
       rc.observacao AS note
     FROM CHAMADA c JOIN TURMA t ON t.id = c.turma_id
     LEFT JOIN LOTACAO l ON l.id = c.id_lotacao
     JOIN REGISTRO_CHAMADA rc ON rc.chamada_id = c.id JOIN ALUNO a ON a.id = rc.aluno_id
     WHERE t.id = $1 AND c.data_aula = $2
       AND ($3 = 'admin' OR t.escola_id = $4)
       AND ($3 <> 'teacher' OR (c.id_lotacao = $5 AND l.id_professor = $6 AND l.ativa))
       AND ($7::uuid IS NULL OR c.id_lotacao = $7)
     ORDER BY a.nome_aluno`, [classId, lessonDate, req.user.role, req.user.schoolId, lotacaoId || null, req.user.id, lotacaoId || null],
  );
  res.json({ chamada: rows });
});

router.put('/', allowRoles('teacher'), validate(saveSchema), async (req, res) => {
  const { classId, lotacaoId, lessonDate, records } = req.validated.body;
  const uniqueIds = new Set(records.map(({ studentId }) => studentId));
  if (uniqueIds.size !== records.length) return res.status(400).json({ error: 'Há alunos repetidos na chamada.' });
  const saved = await inTransaction(async (client) => {
    const { rows: [dateCheck] } = await client.query(
      'SELECT $1::date > CURRENT_DATE AS future', [lessonDate],
    );
    if (dateCheck.future) return { reason: 'future' };
    const { rows: [classRow] } = await client.query(
      `SELECT t.id FROM TURMA t JOIN LOTACAO l ON l.id_turma = t.id
       WHERE t.id = $1 AND l.id = $2 AND l.id_professor = $3 AND l.ativa
         AND l.ano_letivo = t.ano_letivo AND t.status_turma`, [classId, lotacaoId, req.user.id],
    );
    if (!classRow) return null;
    const { rows: enrolled } = await client.query(
      `SELECT at.aluno_id FROM ALUNO_TURMA at JOIN ALUNO a ON a.id = at.aluno_id
       WHERE at.turma_id = $1 AND at.data_saida IS NULL AND a.status_aluno`, [classId],
    );
    const enrolledIds = new Set(enrolled.map(({ aluno_id: id }) => id));
    if (enrolledIds.size !== records.length || records.some(({ studentId }) => !enrolledIds.has(studentId))) {
      return { reason: 'roster', expected: enrolledIds.size };
    }
    const { rows: [session] } = await client.query(
      `INSERT INTO CHAMADA (turma_id, id_lotacao, data_aula, registrada_por) VALUES ($1, $2, $3, $4)
       ON CONFLICT (id_lotacao, data_aula) WHERE id_lotacao IS NOT NULL
       DO UPDATE SET registrada_por = EXCLUDED.registrada_por RETURNING id`,
      [classId, lotacaoId, lessonDate, req.user.id],
    );
    for (const record of records) {
      const situation = statusToDatabase[record.status];
      const note = record.note || null;
      const { rows: [previous] } = await client.query(
        `SELECT situacao, observacao FROM REGISTRO_CHAMADA
         WHERE chamada_id = $1 AND aluno_id = $2 FOR UPDATE`, [session.id, record.studentId],
      );
      await client.query(
        `INSERT INTO REGISTRO_CHAMADA (chamada_id, aluno_id, situacao, observacao) VALUES ($1, $2, $3, $4)
         ON CONFLICT (chamada_id, aluno_id) DO UPDATE SET situacao = EXCLUDED.situacao, observacao = EXCLUDED.observacao, marcado_em = NOW()`,
        [session.id, record.studentId, situation, note],
      );
      if (!previous || previous.situacao !== situation || previous.observacao !== note) {
        await client.query(
          `INSERT INTO AUDITORIA_ACADEMICA
           (aluno_id, turma_id, usuario_id, tipo_registro, operacao, chamada_id, data_aula, valor_anterior, valor_novo)
           VALUES ($1, $2, $3, 'frequencia', $4, $5, $6, $7::jsonb, $8::jsonb)`,
          [record.studentId, classId, req.user.id, previous ? 'alteracao' : 'insercao', session.id, lessonDate,
            previous ? JSON.stringify({ status: previous.situacao, note: previous.observacao }) : null,
            JSON.stringify({ status: situation, note })],
        );
      }
    }
    const studentIds = records.map(({ studentId }) => studentId);
    const { rows: [notification] } = await client.query(
      `WITH frequencia_30_dias AS (
         SELECT rc.aluno_id,
           COUNT(*)::int AS registros,
           COUNT(*) FILTER (WHERE rc.situacao IN ('ausente', 'falta_justificada'))::int AS ausencias
         FROM REGISTRO_CHAMADA rc
         JOIN CHAMADA c ON c.id = rc.chamada_id
         JOIN ALUNO_TURMA at ON at.aluno_id = rc.aluno_id AND at.turma_id = c.turma_id AND at.data_saida IS NULL
         WHERE rc.aluno_id = ANY($1::uuid[])
           AND c.data_aula BETWEEN CURRENT_DATE - 29 AND CURRENT_DATE
         GROUP BY rc.aluno_id
       ), alertas_criados AS (
         INSERT INTO ALERTA (aluno_id, tipo, situacao, nivel_risco, origem, resumo)
         SELECT f.aluno_id, 'frequencia', 'novo', 'baixo', 'regra_sistema',
           format('Regra de frequência: %s%% de ausências nas aulas dos últimos 30 dias (%s de %s registros), incluindo faltas justificadas. O sistema gerou este alerta ao atingir o limite de 33%%.',
             to_char(100.0 * f.ausencias / f.registros, 'FM990D0'), f.ausencias, f.registros)
         FROM frequencia_30_dias f
         JOIN ALUNO a ON a.id = f.aluno_id AND a.status_aluno
         WHERE f.registros > 0 AND f.ausencias::numeric / f.registros >= 0.33
         ON CONFLICT DO NOTHING
         RETURNING id
       )
       SELECT COUNT(*)::int AS alerts_created FROM alertas_criados`,
      [studentIds],
    );
    return { sessionId: session.id, alertsCreated: notification.alerts_created };
  });
  if (saved === null) return res.status(403).json({ error: 'Esta turma não está vinculada ao seu perfil.' });
  if (saved?.reason === 'future') return res.status(400).json({ error: 'Não é possível registrar chamada para uma data futura.' });
  if (saved?.reason === 'roster') return res.status(400).json({ error: `Informe a situação de todos os ${saved.expected} alunos ativos da turma.` });
  res.json({ sessionId: saved.sessionId, registrosSalvos: records.length, alertsCreated: saved.alertsCreated });
});

export default router;
