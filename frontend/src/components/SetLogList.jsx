// รายการ set ที่บันทึกแล้วของท่าหนึ่ง พร้อมปุ่มแก้ (PATCH) และลบ (DELETE) — คนที่ 3
import { useState } from "react";
import { Check, LoaderCircle, Pencil, Trash2, X } from "lucide-react";
import { deleteSet, patchSet } from "../api/sessions";
import { formatKg, formFromSet, parseSetForm, patchPayload, setDetailText } from "../lib/workoutLog";
import SetFields from "./SetFields";

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-ink";
const ICON_BUTTON = `inline-flex h-11 w-11 items-center justify-center rounded-sm text-muted transition-colors duration-150 hover:bg-surface-2 hover:text-fg disabled:opacity-60 ${FOCUS_RING}`;
const SMALL_BUTTON = `inline-flex min-h-11 items-center justify-center gap-1.5 rounded-sm px-3 text-sm font-semibold transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS_RING}`;

function EditRow({ sessionId, set, onUpdated, onCancel }) {
  const [form, setForm] = useState(() => formFromSet(set));
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function save(event) {
    event.preventDefault();
    const { values, error: formError } = parseSetForm(form);
    if (formError) {
      setError(formError);
      return;
    }
    const changes = patchPayload(values, set);
    if (Object.keys(changes).length === 0) {
      onCancel(); // ไม่มีอะไรเปลี่ยน ไม่ต้องยิง PATCH (backend ตอบ 422 ถ้า body ว่าง)
      return;
    }
    setSaving(true);
    setError("");
    try {
      onUpdated(await patchSet(sessionId, set.set_log_id, changes));
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  return (
    <li className="py-3">
      <form onSubmit={save} noValidate className="space-y-2">
        <p className="text-sm font-medium">แก้ set ที่ {set.set_number}</p>
        <SetFields
          idPrefix={`edit-${set.set_log_id}`}
          values={form}
          onChange={setForm}
          disabled={saving}
          invalid={Boolean(error)}
        />
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <div className="flex gap-2">
          <button
            type="submit"
            disabled={saving}
            className={`${SMALL_BUTTON} flex-1 bg-brand text-on-brand hover:bg-brand-hover`}
          >
            {saving ? (
              <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Check className="h-4 w-4" aria-hidden="true" />
            )}
            บันทึกการแก้ไข
          </button>
          <button
            type="button"
            onClick={onCancel}
            disabled={saving}
            className={`${SMALL_BUTTON} border border-line-strong bg-surface text-muted hover:bg-surface-2`}
          >
            ยกเลิก
          </button>
        </div>
      </form>
    </li>
  );
}

export default function SetLogList({ sessionId, sets, onUpdated, onDeleted }) {
  const [editingId, setEditingId] = useState(null);
  const [confirmId, setConfirmId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [error, setError] = useState("");

  async function remove(set) {
    setDeletingId(set.set_log_id);
    setError("");
    try {
      await deleteSet(sessionId, set.set_log_id); // 204 ไม่มี body
      setConfirmId(null);
      await onDeleted();
    } catch (err) {
      setError(`ลบ set ไม่สำเร็จ: ${err.message}`);
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div>
      <ol className="divide-y divide-line border-y border-line">
        {sets.map((set) => {
          if (editingId === set.set_log_id) {
            return (
              <EditRow
                key={set.set_log_id}
                sessionId={sessionId}
                set={set}
                onCancel={() => setEditingId(null)}
                onUpdated={(detail) => {
                  setEditingId(null);
                  onUpdated(detail);
                }}
              />
            );
          }
          const weight = formatKg(set.actual_weight);
          const detail = setDetailText(set);
          const confirming = confirmId === set.set_log_id;
          return (
            <li key={set.set_log_id} className="grid grid-cols-[3rem_minmax(0,1fr)_auto] items-center gap-2 py-2">
              <span className="leading-none">
                <span className="block text-[10px] tracking-widest text-subtle">SET</span>
                <span className="font-display text-2xl">{set.set_number}</span>
              </span>
              <span className="min-w-0">
                <span className="block font-display text-xl leading-tight">
                  {weight ?? <span className="text-muted">ไม่ใส่น้ำหนัก</span>} × {set.actual_reps}
                  <span className="ml-1 font-sans text-sm text-muted">reps</span>
                </span>
                {detail && <span className="block truncate text-xs text-muted">{detail}</span>}
              </span>
              {confirming ? (
                <span className="flex items-center gap-1">
                  <span className="hidden text-xs text-danger sm:inline">ลบ set นี้?</span>
                  <button
                    type="button"
                    onClick={() => remove(set)}
                    disabled={deletingId !== null}
                    className={`${SMALL_BUTTON} border border-danger text-danger hover:bg-danger-bg`}
                  >
                    {deletingId === set.set_log_id && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
                    ลบ
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmId(null)}
                    aria-label="ยกเลิกการลบ"
                    className={ICON_BUTTON}
                  >
                    <X className="h-5 w-5" aria-hidden="true" />
                  </button>
                </span>
              ) : (
                <span className="flex items-center">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmId(null);
                      setEditingId(set.set_log_id);
                    }}
                    aria-label={`แก้ set ที่ ${set.set_number}`}
                    className={ICON_BUTTON}
                  >
                    <Pencil className="h-4.5 w-4.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmId(set.set_log_id)}
                    aria-label={`ลบ set ที่ ${set.set_number}`}
                    className={`${ICON_BUTTON} hover:text-danger`}
                  >
                    <Trash2 className="h-4.5 w-4.5" aria-hidden="true" />
                  </button>
                </span>
              )}
            </li>
          );
        })}
      </ol>
      {error && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
