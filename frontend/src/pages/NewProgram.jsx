import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowUpDown,
  Check,
  ChevronLeft,
  CircleAlert,
  LoaderCircle,
  PersonStanding,
  Plus,
  Repeat,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from "lucide-react";
import { getProfile } from "../api/profile";
import { getExercises } from "../api/equipment";
import { createProgram, previewProgram } from "../api/programs";
import { DAY_TYPES, dayTypeLabel } from "../lib/dayTypes";
import { formatRest } from "../lib/format";
import { muscleLabel } from "../lib/labels";

// สไตล์การเล่น (FRONTEND_SHARED ข้อ 7) — minDays = จำนวนวัน/สัปดาห์ขั้นต่ำ
const STYLES = [
  {
    value: "auto",
    label: "ให้ระบบเลือกให้",
    hint: "ระบบจัดให้ตามจำนวนวันที่เล่นได้",
    icon: Sparkles,
    minDays: 1,
    recommended: true,
  },
  {
    value: "full_body",
    label: "เล่นทั้งตัวทุกครั้ง",
    hint: "ทุกครั้งฝึกครบ ขา อก หลัง ไหล่ ท้อง",
    icon: PersonStanding,
    minDays: 1,
  },
  {
    value: "upper_lower",
    label: "แยกส่วนบน / ส่วนล่าง",
    hint: "วันหนึ่งอก หลัง ไหล่ แขน อีกวันขาและท้อง",
    icon: ArrowUpDown,
    minDays: 2,
  },
  {
    value: "push_pull_legs",
    label: "แยกวันดัน / ดึง / ขา",
    hint: "ดัน (อก ไหล่ หลังแขน), ดึง (หลัง หน้าแขน), ขา",
    icon: Repeat,
    minDays: 3,
  },
  {
    value: "custom",
    label: "กำหนดเองแต่ละวัน",
    hint: "เลือกเองว่าวันที่ 1, 2, 3... เล่นอะไร",
    icon: SlidersHorizontal,
    minDays: 1,
  },
];

const NAME_MAX = 100;
const MAX_FREESTYLE_START = 6; // จำนวนแถวเริ่มต้นของ Freestyle = min(days_per_week, 6)

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-ink";
const PRIMARY_BTN = `inline-flex min-h-12 items-center justify-center gap-2 rounded-sm bg-brand px-4 py-3 font-semibold text-on-brand transition-colors duration-150 hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS_RING}`;
const SECONDARY_BTN = `inline-flex min-h-12 items-center justify-center gap-2 rounded-sm border border-line-strong bg-surface px-4 py-3 font-semibold text-muted transition-colors duration-150 hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS_RING}`;
const SELECT_CLASS = `min-h-11 rounded-sm border border-line-strong bg-surface px-3 py-2 text-base disabled:opacity-60 ${FOCUS_RING}`;

function ErrorBox({ error, boxRef, settingsLink }) {
  if (!error) return null;
  return (
    <div
      ref={boxRef}
      role="alert"
      tabIndex={-1}
      className="flex gap-2 rounded-sm border border-danger/40 bg-danger-bg p-3 text-sm text-danger outline-none focus-visible:ring-2 focus-visible:ring-danger"
    >
      <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div>
        <p>{error}</p>
        {settingsLink && (
          <Link to="/onboarding" className="mt-1 inline-block font-semibold underline underline-offset-2">
            ไปที่หน้าตั้งค่า
          </Link>
        )}
      </div>
    </div>
  );
}

// ขั้น A — การ์ดสไตล์การเล่น
function StyleOption({ style, selected, disabled, onSelect }) {
  const Icon = style.icon;
  return (
    <label
      className={`flex min-h-16 items-start gap-3 rounded-sm border p-4 transition-colors duration-150 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand ${
        disabled
          ? "cursor-not-allowed border-line bg-ink text-subtle"
          : selected
            ? "cursor-pointer border-brand bg-brand/10"
            : "cursor-pointer border-line bg-surface hover:border-brand"
      }`}
    >
      <input
        type="radio"
        name="style"
        value={style.value}
        checked={selected}
        disabled={disabled}
        onChange={onSelect}
        className="sr-only"
      />
      <Icon
        className={`mt-0.5 h-6 w-6 shrink-0 ${disabled ? "text-subtle" : "text-brand"}`}
        aria-hidden="true"
      />
      <span className="flex-1">
        <span className="flex flex-wrap items-center gap-2 font-semibold text-fg">
          <span className={disabled ? "text-subtle" : undefined}>{style.label}</span>
          {style.recommended && (
            <span className="rounded-full border border-brand px-2 py-0.5 text-xs font-semibold text-brand-soft">
              แนะนำ
            </span>
          )}
        </span>
        <span className={`mt-0.5 block text-sm ${disabled ? "text-subtle" : "text-muted"}`}>
          {disabled ? `ต้องเล่นอย่างน้อย ${style.minDays} วัน/สัปดาห์` : style.hint}
        </span>
      </span>
      {selected && <Check className="h-5 w-5 shrink-0 text-brand" aria-hidden="true" />}
    </label>
  );
}

// dropdown ประเภทวัน (ใช้ทั้ง Freestyle และหัวการ์ดวันในร่าง)
function DayTypeSelect({ id, value, onChange, disabled, label }) {
  return (
    <select
      id={id}
      aria-label={label}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      className={SELECT_CLASS}
    >
      {DAY_TYPES.map((d) => (
        <option key={d.value} value={d.value}>
          {d.label}
        </option>
      ))}
    </select>
  );
}

// ขั้น B — การ์ดวันในร่าง
function DraftDay({ day, items, exerciseMap, busy, onChangeType }) {
  return (
    <section className="rounded-sm border border-line bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
        <h3 className="font-bold">
          วันที่ {day.day_order}
          <span className="font-normal text-subtle"> · {dayTypeLabel(day.day_type)}</span>
        </h3>
        <DayTypeSelect
          id={`day-type-${day.day_order}`}
          label={`เปลี่ยนประเภทวันที่ ${day.day_order}`}
          value={day.day_type}
          disabled={busy}
          onChange={onChangeType}
        />
      </div>
      <ol className="divide-y divide-line">
        {items.map((item) => {
          const exercise = exerciseMap.get(item.exercise_id);
          const muscle = muscleLabel(exercise?.muscle_group);
          return (
            <li key={item.exercise_order} className="flex gap-3 px-4 py-3">
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface-2 text-xs font-semibold text-muted">
                {item.exercise_order}
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-medium text-fg">
                  {exercise?.exercise_name ?? `ท่า #${item.exercise_id}`}
                </p>
                <p className="text-sm text-muted">
                  {muscle && <span>{muscle} · </span>}
                  {item.target_sets} เซ็ต × {item.rep_min}–{item.rep_max} ครั้ง
                  {item.target_rpe != null && <span> · RPE {Number(item.target_rpe)}</span>}
                  <span> · พัก {formatRest(item.target_rest_seconds)}</span>
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export default function NewProgram() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [noProfile, setNoProfile] = useState(false);
  const [profile, setProfile] = useState(null);
  const [exercises, setExercises] = useState([]);

  // ขั้น A
  const [style, setStyle] = useState("auto");
  const [freeDays, setFreeDays] = useState([]); // Freestyle: ["full_body", ...]

  // ขั้น B/C
  const [draft, setDraft] = useState(null); // response ของ preview
  const [name, setName] = useState("");
  const [nameEdited, setNameEdited] = useState(false);
  const [busy, setBusy] = useState(false); // กำลังสร้างร่างหรือบันทึก
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  // error ที่ต้องไปแก้ที่หน้าตั้งค่า (preview ตอบ 422/404 เรื่อง profile, จำนวนวัน, อุปกรณ์)
  const [errorNeedsSettings, setErrorNeedsSettings] = useState(false);
  const [nameError, setNameError] = useState("");
  const errorRef = useRef(null);
  const draftHeadingRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [loadedProfile, allExercises] = await Promise.all([
          getProfile().catch((err) => {
            if (err.status === 404) return null;
            throw err;
          }),
          getExercises(),
        ]);
        if (cancelled) return;
        if (!loadedProfile) {
          setNoProfile(true);
          return;
        }
        setProfile(loadedProfile);
        setExercises(allExercises);
        setFreeDays(
          Array(Math.min(loadedProfile.days_per_week, MAX_FREESTYLE_START)).fill("full_body"),
        );
      } catch (err) {
        if (!cancelled) setLoadError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const exerciseMap = useMemo(
    () => new Map(exercises.map((exercise) => [exercise.exercise_id, exercise])),
    [exercises],
  );

  // จัดกลุ่มท่าในร่างตาม day_order
  const draftDays = useMemo(() => {
    if (!draft) return [];
    return draft.days.map((day) => ({
      day,
      items: draft.program.exercises
        .filter((item) => item.day_order === day.day_order)
        .sort((a, b) => a.exercise_order - b.exercise_order),
    }));
  }, [draft]);

  function showError(message, { settingsLink = false } = {}) {
    setError(message);
    setErrorNeedsSettings(settingsLink);
    requestAnimationFrame(() => errorRef.current?.focus());
  }

  // เรียก preview (ไม่บันทึก) — options = { split } หรือ { days }
  async function requestDraft(options, { fromStyleStep = false } = {}) {
    setBusy(true);
    setError("");
    try {
      const result = await previewProgram(options);
      setDraft(result);
      if (!nameEdited) setName(result.program.program_name);
      setNameError("");
      if (fromStyleStep) {
        window.scrollTo({ top: 0 });
        requestAnimationFrame(() => draftHeadingRef.current?.focus());
      }
    } catch (err) {
      if (err.status === 405 || (err.status === 404 && err.message === "Not Found")) {
        showError("ระบบสร้างโปรแกรมยังไม่พร้อม");
      } else {
        showError(err.message, { settingsLink: err.status === 422 || err.status === 404 });
      }
    } finally {
      setBusy(false);
    }
  }

  function handleGenerate() {
    requestDraft(style === "custom" ? { days: freeDays } : { split: style }, { fromStyleStep: true });
  }

  // เปลี่ยนประเภทวันในร่าง → สร้างร่างใหม่ด้วย days ที่แก้เฉพาะวันนั้น
  function changeDraftDay(dayOrder, dayType) {
    const days = draft.days.map((day) => (day.day_order === dayOrder ? dayType : day.day_type));
    requestDraft({ days });
  }

  function reshuffle() {
    requestDraft({ days: draft.days.map((day) => day.day_type) });
  }

  function backToStyles() {
    setDraft(null);
    setError("");
    setNameEdited(false);
  }

  async function handleSave() {
    const trimmed = name.trim();
    if (!trimmed) {
      setNameError("กรุณาตั้งชื่อโปรแกรม");
      document.getElementById("program-name")?.focus();
      return;
    }
    setNameError("");
    setBusy(true);
    setSaving(true);
    setError("");
    try {
      // ส่ง program ทั้งก้อน แก้แค่ชื่อ (ห้ามเพิ่ม key อื่น)
      const saved = await createProgram({ ...draft.program, program_name: trimmed });
      navigate(`/programs/${saved.program_id}`);
    } catch (err) {
      showError(`บันทึกไม่สำเร็จ: ${err.message}`);
      setBusy(false);
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <p role="status" className="flex items-center gap-2 text-muted">
        <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
        กำลังโหลด...
      </p>
    );
  }
  if (loadError) {
    return (
      <div role="alert" className="rounded-sm border border-danger/40 bg-danger-bg p-4 text-danger">
        โหลดข้อมูลไม่สำเร็จ: {loadError}
      </div>
    );
  }
  if (noProfile) {
    return (
      <div className="rounded-sm border border-dashed border-line-strong bg-surface p-8 text-center">
        <p className="font-semibold text-fg">ตั้งค่า profile ก่อน</p>
        <p className="mt-1 text-sm text-muted">
          ระบบต้องรู้ระดับ เป้าหมาย จำนวนวัน และอุปกรณ์ของคุณก่อนจัดตาราง
        </p>
        <Link to="/onboarding" className={`${PRIMARY_BTN} mt-4`}>
          ไปที่หน้าตั้งค่า
        </Link>
      </div>
    );
  }

  const daysPerWeek = profile.days_per_week;

  // ---------- ขั้น B/C: ดูร่าง ปรับ และบันทึก ----------
  if (draft) {
    return (
      <div className="space-y-6">
        <div>
          <p className="text-sm font-semibold text-brand">ร่างตาราง · ยังไม่บันทึก</p>
          <h1 ref={draftHeadingRef} tabIndex={-1} className="outline-none">
            <span className="block font-display text-6xl leading-[0.9]">DRAFT</span>
          <span className="mt-1 block text-lg font-bold">ดูและปรับตาราง</span>
          </h1>
          <p className="text-sm text-muted">
            เปลี่ยนประเภทของแต่ละวันได้ หรือกดสุ่มท่าใหม่ พอใจแล้วกด "ใช้ตารางนี้"
          </p>
        </div>

        <div>
          <label htmlFor="program-name" className="mb-1 block text-sm font-semibold text-muted">
            ชื่อโปรแกรม
          </label>
          <input
            id="program-name"
            type="text"
            value={name}
            maxLength={NAME_MAX}
            disabled={busy}
            onChange={(e) => {
              setName(e.target.value);
              setNameEdited(true);
              setNameError("");
            }}
            aria-invalid={nameError ? true : undefined}
            aria-describedby="program-name-help"
            className={`min-h-11 w-full rounded-sm border bg-surface px-3 py-2 text-base disabled:opacity-60 ${FOCUS_RING} ${
              nameError ? "border-danger" : "border-line-strong"
            }`}
          />
          <p id="program-name-help" className={`mt-1 text-sm ${nameError ? "font-medium text-danger" : "text-subtle"}`}>
            {nameError || `${name.length}/${NAME_MAX} ตัวอักษร`}
          </p>
        </div>

        <ErrorBox error={error} boxRef={errorRef} settingsLink={errorNeedsSettings} />

        <div className="relative space-y-4" aria-busy={busy}>
          {busy && !saving && (
            <p role="status" className="flex items-center gap-2 text-sm text-muted">
              <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
              กำลังสร้างร่างใหม่...
            </p>
          )}
          <div className={`space-y-4 transition-opacity duration-200 ${busy && !saving ? "opacity-50" : ""}`}>
            {draftDays.map(({ day, items }) => (
              <DraftDay
                key={day.day_order}
                day={day}
                items={items}
                exerciseMap={exerciseMap}
                busy={busy}
                onChangeType={(value) => changeDraftDay(day.day_order, value)}
              />
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-3 border-t border-line pt-5 sm:flex-row">
          <button type="button" onClick={backToStyles} disabled={busy} className={SECONDARY_BTN}>
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            ย้อนกลับไปเลือกสไตล์
          </button>
          <button type="button" onClick={reshuffle} disabled={busy} className={SECONDARY_BTN}>
            <Shuffle className="h-5 w-5" aria-hidden="true" />
            สุ่มท่าใหม่
          </button>
          <button type="button" onClick={handleSave} disabled={busy} className={`${PRIMARY_BTN} sm:flex-1`}>
            {saving ? (
              <>
                <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden="true" />
                กำลังบันทึก...
              </>
            ) : (
              <>
                <Check className="h-5 w-5" aria-hidden="true" />
                ใช้ตารางนี้
              </>
            )}
          </button>
        </div>
      </div>
    );
  }

  // ---------- ขั้น A: เลือกสไตล์การเล่น ----------
  return (
    <div className="space-y-6">
      <div>
        <h1>
          <span className="block font-display text-6xl leading-[0.9]">NEW PLAN</span>
          <span className="mt-1 block text-lg font-bold">สร้างโปรแกรมใหม่</span>
        </h1>
        <p className="text-sm text-muted">
          เลือกสไตล์การเล่น ระบบจะจัดตาราง {daysPerWeek} วัน/สัปดาห์ ตามที่ตั้งไว้ (
          <Link to="/onboarding" className="font-medium text-brand underline underline-offset-2">
            แก้จำนวนวัน
          </Link>
          )
        </p>
      </div>

      <fieldset className="space-y-3">
        <legend className="mb-2 text-sm font-semibold text-muted">สไตล์การเล่น</legend>
        {STYLES.map((option) => (
          <StyleOption
            key={option.value}
            style={option}
            selected={style === option.value}
            disabled={daysPerWeek < option.minDays}
            onSelect={() => setStyle(option.value)}
          />
        ))}
      </fieldset>

      {style === "custom" && (
        <section className="space-y-3 rounded-sm border border-line bg-surface p-4">
          <div>
            <h2 className="font-bold">แต่ละวันเล่นอะไร</h2>
            <p className="text-sm text-muted">
              เลือกได้ 1 ถึง {daysPerWeek} วัน · ตอนนี้ {freeDays.length} วัน
            </p>
          </div>
          <ol className="space-y-2">
            {freeDays.map((dayType, index) => (
              <li key={index} className="flex items-center gap-3">
                <label htmlFor={`free-day-${index}`} className="w-16 shrink-0 text-sm font-medium text-muted">
                  วันที่ {index + 1}
                </label>
                <DayTypeSelect
                  id={`free-day-${index}`}
                  value={dayType}
                  disabled={busy}
                  onChange={(value) =>
                    setFreeDays((prev) => prev.map((d, i) => (i === index ? value : d)))
                  }
                />
                <button
                  type="button"
                  onClick={() => setFreeDays((prev) => prev.filter((_, i) => i !== index))}
                  disabled={busy || freeDays.length <= 1}
                  aria-label={`ลบวันที่ ${index + 1}`}
                  className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-sm text-subtle transition-colors duration-150 hover:bg-danger-bg hover:text-danger disabled:cursor-not-allowed disabled:opacity-40 ${FOCUS_RING}`}
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ol>
          <button
            type="button"
            onClick={() => setFreeDays((prev) => [...prev, "full_body"])}
            disabled={busy || freeDays.length >= daysPerWeek}
            className={`inline-flex min-h-11 items-center gap-1.5 rounded-sm px-3 text-sm font-medium text-brand transition-colors duration-150 hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            เพิ่มวัน
          </button>
        </section>
      )}

      <ErrorBox error={error} boxRef={errorRef} settingsLink={errorNeedsSettings} />

      <button type="button" onClick={handleGenerate} disabled={busy} className={`${PRIMARY_BTN} w-full`}>
        {busy ? (
          <>
            <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden="true" />
            กำลังสร้างตาราง...
          </>
        ) : (
          <>
            <Sparkles className="h-5 w-5" aria-hidden="true" />
            สร้างตาราง
          </>
        )}
      </button>
    </div>
  );
}
