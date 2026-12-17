// ASSUMED floor layout: the API gives no positions. In production this would come from plant
// configuration. Zones and machines missing here are still shown, placed automatically.

export interface FloorLayoutConfig {
  /** Zone ids in production-line order (material flows left to right). */
  lineOrder: string[];
  /** Per zone, machine ids in station order along the line. */
  machineOrder: Record<string, string[]>;
}

export const FLOOR_LAYOUT: FloorLayoutConfig = {
  lineOrder: ["assembly", "welding", "painting", "packaging"],
  machineOrder: {
    assembly: ["conveyor-01", "cnc-mill-01", "cnc-mill-02", "robot-arm-01"],
    welding: ["robot-arm-02", "welder-01", "welder-02"],
    painting: ["conveyor-02", "spray-01", "spray-02"],
    packaging: ["conveyor-03", "robot-arm-03", "press-01", "conveyor-04"],
  },
};
