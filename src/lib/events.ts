import { preview } from "./content";

export function eventParticipation(
  event: { target: "全寮生" | "役員" | "寮友会として参加"; attendance?: "必須" | "任意" | "要確認" },
  isPreview = preview,
): string {
  if (event.target === "寮友会として参加") return "寮友会として参加";
  if (event.target === "役員") return "役員が運営";
  if (event.attendance === "要確認") {
    return isPreview ? "全寮生・参加【要確認】" : "全寮生";
  }
  return `全寮生・参加${event.attendance}`;
}
