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
};

export const focusLabel = (value) => (value ? FOCUS_LABELS[value] ?? value : null);

// fitness_level และ workout_location ของ profile
export const LEVEL_LABELS = {
  Beginner: "มือใหม่",
  Intermediate: "ระดับกลาง",
  Advanced: "ขั้นสูง",
};

export const LOCATION_LABELS = {
  Home: "ที่บ้าน",
  Gym: "ที่ยิม",
};
