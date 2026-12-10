// ข้อความไทยของค่าที่ backend ส่งมาเป็นภาษาอังกฤษ

// muscle_group ของ exercises
export const MUSCLE_LABELS = {
  Chest: "อก",
  Back: "หลัง",
  Shoulders: "ไหล่",
  Biceps: "หน้าแขน",
  Triceps: "หลังแขน",
  Legs: "ขา",
  Core: "ท้อง",
  "Full Body": "ทั้งตัว",
  Arms: "แขน",
  Neck: "คอ",
};

export const muscleLabel = (value) => (value ? MUSCLE_LABELS[value] ?? value : null);

// focus_area ของโปรแกรม (= primary_goal ของ profile)
export const FOCUS_LABELS = {
  "Build muscle": "เพิ่มกล้ามเนื้อ",
  "Lose fat": "ลดไขมัน",
  "General fitness": "สุขภาพทั่วไป",
  "Maintain weight": "คงน้ำหนัก",
  "Lose fat and build muscle": "ลดไขมัน + เพิ่มกล้าม",
};

// focus_area อาจมีส่วนเน้นต่อท้าย เช่น "Build muscle +Chest/Biceps" หรือ "Focus: Chest/Biceps"
export const focusLabel = (value) => {
  if (!value) return null;
  if (FOCUS_LABELS[value]) return FOCUS_LABELS[value];
  const [goal, extra] = value.split(" +");
  const muscles = (extra ?? value.replace(/^Focus:\s*/, "")).split("/").map((m) => MUSCLE_LABELS[m.trim()] ?? m.trim());
  if (extra !== undefined) return `${FOCUS_LABELS[goal] ?? goal} · เน้น${muscles.join(" ")}`;
  if (value.startsWith("Focus:")) return `เน้น${muscles.join(" ")}`;
  return value;
};

// fitness_level และ workout_location ของ profile
export const LEVEL_LABELS = {
  Beginner: "มือใหม่",
  Novice: "เริ่มคล่อง",
  Intermediate: "ระดับกลาง",
  Advanced: "ขั้นสูง",
  Expert: "ผู้เชี่ยวชาญ",
};

export const LOCATION_LABELS = {
  Home: "ที่บ้าน",
  Gym: "ที่ยิม",
};
