import type { RoomPlan } from "@/types/room";
import { roomAreaMm2 } from "@/engine/measure";
import { formatArea, formatDimension } from "@/engine/units";

interface PrintViewProps {
  title: string;
  plan: RoomPlan;
  /** PNG raster of the Konva stage, captured when the user asked to print. */
  image: string;
}

/** Print-only document: board title, room size and the plan raster. Hidden on
 *  screen, shown instead of the app UI in print media (see styles.css). */
export function PrintView({ title, plan, image }: PrintViewProps) {
  const xs = plan.walls.map((w) => w.startMm.x);
  const ys = plan.walls.map((w) => w.startMm.y);
  const widthMm = Math.max(...xs) - Math.min(...xs);
  const depthMm = Math.max(...ys) - Math.min(...ys);
  return (
    <div className="print-doc">
      <h1>{title}</h1>
      <p className="print-doc-dims">
        {formatArea(plan.unitsDisplay, roomAreaMm2(plan))} · {formatDimension(widthMm, plan.unitsDisplay)} ×{" "}
        {formatDimension(depthMm, plan.unitsDisplay)}
      </p>
      <img src={image} alt="Floor plan" />
    </div>
  );
}
