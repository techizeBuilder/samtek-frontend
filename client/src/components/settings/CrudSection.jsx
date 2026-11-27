// The settings list editor (an inline-edit list + an add form), shared by Super Admin → Settings
// and the Company Admin's Company Settings (feature 28, 24 Nov 2026; moved out of AdminSettings.jsx).
import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Plus, Pencil, Trash2, Save } from 'lucide-react';

// ─── Reusable inline-edit list item ──────────────────────────────────────────
export function ListItem({ item, onSave, onDelete, fields }) {
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({});

  const startEdit = () => {
    const init = {};
    fields.forEach(f => { init[f.key] = item[f.key] ?? ''; });
    setForm(init);
    setEditing(true);
  };

  return editing ? (
    <div className="flex flex-wrap gap-2 items-end p-3 rounded-lg border border-gray-300 bg-gray-50">
      {fields.map(f => (
        <div key={f.key} className="flex-1 min-w-[120px]">
          <Label className="text-xs text-gray-600 mb-1 block">{f.label}</Label>
          {f.type === 'textarea'
            ? <Textarea rows={2} className="text-sm" value={form[f.key]} onChange={e => setForm(p => ({ ...p, [f.key]: e.target.value }))} />
            : <Input type={f.type || 'text'} className="h-8 text-sm" value={form[f.key]} onChange={e => setForm(p => ({ ...p, [f.key]: e.target.value }))} />
          }
        </div>
      ))}
      <div className="flex gap-1">
        <Button size="sm" className="h-8" onClick={() => { onSave(form); setEditing(false); }}><Save className="h-3 w-3" /></Button>
        <Button size="sm" variant="ghost" className="h-8" onClick={() => setEditing(false)}>✕</Button>
      </div>
    </div>
  ) : (
    <div className="flex items-center justify-between px-4 py-2.5 bg-white rounded-lg border border-gray-200 hover:border-gray-300 transition-colors">
      <div className="flex-1 min-w-0 flex flex-wrap gap-x-4">
        {fields.filter(f => !f.hideInList).map(f => (
          <span key={f.key} className={f.primary ? 'font-medium text-gray-800' : 'text-sm text-gray-500'}>
            {f.prefix && <span className="text-gray-400 mr-1">{f.prefix}</span>}{item[f.key]}
          </span>
        ))}
      </div>
      <div className="flex gap-1 shrink-0 ml-3">
        <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-gray-500 hover:text-gray-800" onClick={startEdit}><Pencil className="h-3.5 w-3.5" /></Button>
        <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-red-400 hover:text-red-600" onClick={onDelete}><Trash2 className="h-3.5 w-3.5" /></Button>
      </div>
    </div>
  );
}

// ─── Generic CRUD list — shows items + add form directly (no accordion) ───────
export function CrudSection({ title, icon: Icon, items = [], fields, addLabel, onAdd, onUpdate, onDelete, emptyText }) {
  const [adding, setAdding] = useState(false);
  const [newForm, setNewForm] = useState({});

  const startAdd = () => {
    const init = {};
    fields.forEach(f => { init[f.key] = f.default ?? ''; });
    setNewForm(init);
    setAdding(true);
  };

  return (
    <div className="space-y-3">
      {/* Header row */}
      <div className="flex items-center justify-between pb-3 border-b border-gray-100">
        <h3 className="font-medium text-gray-800 text-sm flex items-center gap-2">
          {Icon && <Icon className="h-4 w-4 text-gray-400" />}
          {title}
          <span className="ml-1 text-xs font-normal text-gray-400 bg-gray-100 rounded px-1.5 py-0.5">{items.length}</span>
        </h3>
        <button
          type="button"
          onClick={startAdd}
          className="flex items-center gap-1 text-xs px-2.5 py-1.5 rounded border border-gray-300 text-gray-600 hover:bg-gray-50 transition-colors"
        >
          <Plus className="h-3 w-3" />{addLabel || 'Add'}
        </button>
      </div>

      {/* Inline add form */}
      {adding && (
        <div className="flex flex-wrap gap-2 items-end p-3 rounded-lg border border-gray-300 bg-gray-50">
          {fields.map(f => (
            <div key={f.key} className="flex-1 min-w-[130px]">
              <Label className="text-xs text-gray-600 mb-1 block">{f.label}</Label>
              {f.type === 'textarea'
                ? <Textarea rows={2} className="text-sm" placeholder={f.placeholder || ''} value={newForm[f.key]} onChange={e => setNewForm(p => ({ ...p, [f.key]: e.target.value }))} />
                : <Input type={f.type || 'text'} className="h-8 text-sm" placeholder={f.placeholder || ''} value={newForm[f.key]} onChange={e => setNewForm(p => ({ ...p, [f.key]: e.target.value }))} />
              }
            </div>
          ))}
          <div className="flex gap-1">
            <Button size="sm" className="h-8" onClick={() => { onAdd(newForm); setAdding(false); }}><Plus className="h-3 w-3 mr-1" />Add</Button>
            <Button size="sm" variant="ghost" className="h-8" onClick={() => setAdding(false)}>✕</Button>
          </div>
        </div>
      )}

      {/* Items list */}
      <div className="space-y-1.5">
        {items.length === 0 && !adding && (
          <p className="text-sm text-gray-400 italic py-1">{emptyText || 'No items yet.'}</p>
        )}
        {items.map(item => (
          <ListItem key={item._id} item={item} fields={fields}
            onSave={form => onUpdate(item._id, form)}
            onDelete={() => onDelete(item._id)}
          />
        ))}
      </div>
    </div>
  );
}

export default CrudSection;
