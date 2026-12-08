import { api } from "./client";

export const getEquipment = () => api("/equipment");

export const getUserEquipment = () => api("/user-equipment");

// ส่งเป็นส่วนต่าง: ห้ามว่างทั้งสอง list, ห้ามมี id ซ้ำหรืออยู่ทั้งสอง list
export const patchUserEquipment = ({ add = [], remove = [] }) =>
  api("/user-equipment", {
    method: "PATCH",
    body: { add_equipment_ids: add, remove_equipment_ids: remove },
  });

export const getExercises = () => api("/exercises");

export const getEligibleExercises = () => api("/exercises/eligible");
