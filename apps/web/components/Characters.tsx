'use client';
import { useState } from 'react';
import { api } from '@/lib/api';
import { speakerColor } from '@/lib/speakers';
import type { Character, Project } from '@/lib/types';

const VOICES = [
  { value: '', label: 'Automatic (by gender)' },
  { value: 'km-KH-PisethNeural', label: 'Piseth (male)' },
  { value: 'km-KH-SreymomNeural', label: 'Sreymom (female)' },
];

function Card({ c, color, onChange }: { c: Character; color: string; onChange: () => void }) {
  const [draft, setDraft] = useState(c);
  const set = (k: keyof Character, v: string) => setDraft((d) => ({ ...d, [k]: v }));
  const save = async () => {
    const { id, ...data } = draft;
    await api.updateCharacter(id, data);
    onChange();
  };

  return (
    <div className="char" style={{ borderLeftColor: color }}>
      <div className="grid2">
        <label>Name<input value={draft.name} onChange={(e) => set('name', e.target.value)} onBlur={save} /></label>
        <label>Gender
          <select value={draft.gender} onChange={(e) => { set('gender', e.target.value); setTimeout(save); }}>
            <option value="unknown">Not set</option><option value="male">Male</option><option value="female">Female</option>
          </select>
        </label>
        <label>Age<input placeholder="teen, 30s, elderly" value={draft.age ?? ''} onChange={(e) => set('age', e.target.value)} onBlur={save} /></label>
        <label>Voice
          <select value={draft.voice ?? ''} onChange={(e) => { set('voice', e.target.value); setTimeout(save); }}>
            {VOICES.map((v) => <option key={v.value} value={v.value}>{v.label}</option>)}
          </select>
        </label>
      </div>
      <label>Relationships and status<input placeholder="Mei’s father, strict, speaks formally" value={draft.role ?? ''} onChange={(e) => set('role', e.target.value)} onBlur={save} /></label>
      <label>How they speak<input placeholder="polite, sarcastic, gruff…" value={draft.tone ?? ''} onChange={(e) => set('tone', e.target.value)} onBlur={save} /></label>
      <label>Notes for the translator<input placeholder="Khmer spelling of the name, catchphrases…" value={draft.notes ?? ''} onChange={(e) => set('notes', e.target.value)} onBlur={save} /></label>
      <button className="link danger" onClick={async () => { await api.removeCharacter(c.id); onChange(); }}>Remove character</button>
    </div>
  );
}

export function Characters({ project, onChange }: { project: Project; onChange: () => void }) {
  const [name, setName] = useState('');

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    await api.addCharacter(project.id, { name: name.trim() });
    setName('');
    onChange();
  }

  return (
    <section className="panel stack">
      <h2>Characters</h2>
      <p className="hint">Khmer changes pronouns and politeness by age, gender and relationship. The more you tell the translator, the more natural the result.</p>
      {project.characters.map((c) => (
        <Card key={c.id} c={c} color={speakerColor(project.characters, c.id)} onChange={onChange} />
      ))}
      <form onSubmit={add} className="inline">
        <input placeholder="Add a character name" value={name} onChange={(e) => setName(e.target.value)} />
        <button>Add</button>
      </form>
    </section>
  );
}
