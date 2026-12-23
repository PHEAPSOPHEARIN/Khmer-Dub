import { Injectable } from '@nestjs/common';
import Anthropic from '@anthropic-ai/sdk';
import { PrismaService } from '../prisma.module';
import { StatusService } from '../common/status.service';

const SYSTEM = `You are a professional subtitle translator and dubbing adapter: Mandarin Chinese -> Khmer (ភាសាខ្មែរ).

Rules:
- Translate meaning, emotion and intent, never word-for-word. Write natural spoken Khmer that a native speaker would actually say.
- Khmer pronouns, politeness particles and speech register depend on age, gender, status and relationship. Use the character sheet to choose them for every speaker and keep each character's register consistent across lines.
- Keep character names consistent. If a Khmer spelling is given in the sheet, use it; otherwise transliterate Chinese names into Khmer script the same way every time.
- The text will be spoken aloud by a voice actor within the same time slot, so keep lines short and speakable.
- Keep the tone of the scene: jokes, anger, sarcasm, tenderness, formality.
- Output ONLY a JSON array like [{"id":"...","km":"..."}], one item per input line, same ids. No markdown, no commentary.`;

const CHUNK = 30;

/** Chinese lines -> Khmer lines, using the character sheet and scene context. */
@Injectable()
export class TranslateStep {
  private client = new Anthropic(); // reads ANTHROPIC_API_KEY

  constructor(private db: PrismaService, private status: StatusService) {}

  async run(id: string, onlyEmpty = false, ids?: string[]) {
    const project = await this.db.project.findUniqueOrThrow({
      where: { id },
      include: { characters: true, lines: { orderBy: { index: 'asc' } } },
    });
    const byId = new Map(project.characters.map((c) => [c.id, c]));
    const sheet = project.characters.map((c) => ({
      name: c.name, gender: c.gender, age: c.age, relationship: c.role, tone: c.tone, notes: c.notes,
    }));

    const todo = project.lines.filter((l) => (!ids?.length || ids.includes(l.id)) && l.zh.trim() && (!onlyEmpty || !l.km.trim()));
    if (!todo.length) return;
    await this.status.set(id, 'TRANSLATING', 0);

    for (let i = 0; i < todo.length; i += CHUNK) {
      const chunk = todo.slice(i, i + CHUNK);
      const firstIdx = project.lines.findIndex((l) => l.id === chunk[0].id);
      const before = project.lines.slice(Math.max(0, firstIdx - 4), firstIdx).filter((l) => l.km.trim());

      const payload = {
        scene_context: project.context || '(none given)',
        characters: sheet,
        previous_lines_for_continuity: before.map((l) => ({
          speaker: l.characterId ? byId.get(l.characterId)?.name ?? null : null, zh: l.zh, km: l.km,
        })),
        translate: chunk.map((l) => ({
          id: l.id,
          speaker: l.characterId ? byId.get(l.characterId)?.name ?? 'unknown' : 'unknown',
          seconds: Number((l.end - l.start).toFixed(1)),
          zh: l.zh,
        })),
      };

      const res = await this.client.messages.create({
        model: process.env.CLAUDE_MODEL ?? 'claude-sonnet-5-5',
        max_tokens: 8000,
        system: SYSTEM,
        messages: [{ role: 'user', content: JSON.stringify(payload) }],
      });

      const text = res.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
      const items = this.parse(text);
      const valid = new Set(chunk.map((l) => l.id));

      await this.db.$transaction(
        items
          .filter((it) => valid.has(it.id) && typeof it.km === 'string')
          .map((it) => this.db.line.update({ where: { id: it.id }, data: { km: it.km.trim(), ttsPath: null, ttsDur: null } })),
      );
      // Reflect new translations in the continuity context of the next chunk.
      for (const it of items) {
        const l = project.lines.find((x) => x.id === it.id);
        if (l && typeof it.km === 'string') l.km = it.km.trim();
      }
      await this.status.set(id, 'TRANSLATING', Math.round(((i + chunk.length) / todo.length) * 100));
    }
  }

  private parse(text: string): { id: string; km: string }[] {
    const start = text.indexOf('[');
    const end = text.lastIndexOf(']');
    if (start < 0 || end < start) throw new Error('Translator did not return JSON');
    return JSON.parse(text.slice(start, end + 1));
  }
}
