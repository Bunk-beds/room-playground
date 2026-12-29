import type { DisplayUnits, RoomContext, RoomPlan } from "@/types/room";
import { type RoomPresetKey } from "@/engine/roomPresets";

interface RoomContextPanelProps {
  plan: RoomPlan;
  onPreset: (key: RoomPresetKey) => void;
  onContext: (patch: Partial<RoomContext>) => void;
  onUnits: (units: DisplayUnits) => void;
}

export function RoomContextPanel({ plan, onPreset, onContext, onUnits }: RoomContextPanelProps) {
  const { context } = plan;
  return (
    <section className="panel" aria-label="Room context">
      <details className="panel-details" open>
      <summary>Room Context</summary>
      <div className="field">
        <label htmlFor="rp-preset">Room shape preset</label>
        <select
          id="rp-preset"
          defaultValue="rectangle"
          onChange={(e) => onPreset(e.target.value as RoomPresetKey)}
        >
          <option value="rectangle">Rectangle</option>
          <option value="l_shape">L-shape</option>
          <option value="alcove">Alcove</option>
          <option value="bay_window">Bay window</option>
          <option value="open_plan">Open plan</option>
          <option value="studio">Studio</option>
        </select>
        <p className="small">Switching a preset replaces walls and openings. Furniture is kept.</p>
      </div>
      <div className="field">
        <label htmlFor="rc-occupants">Occupants</label>
        <input
          id="rc-occupants"
          type="number"
          min={1}
          max={10}
          value={context.occupants}
          onChange={(e) => onContext({ occupants: Math.min(10, Math.max(1, Number(e.target.value) || 1)) })}
        />
      </div>
      <div className="field">
        <label htmlFor="rc-type">Room type</label>
        <select
          id="rc-type"
          value={context.roomType}
          onChange={(e) => onContext({ roomType: e.target.value as RoomContext["roomType"] })}
        >
          <option value="bedroom">Bedroom</option>
          <option value="living_room">Living room</option>
          <option value="home_office">Home office</option>
          <option value="studio">Studio</option>
          <option value="dining">Dining</option>
          <option value="other">Other</option>
        </select>
      </div>
      <div className="field">
        <label htmlFor="rc-style">Interior style</label>
        <input
          id="rc-style"
          value={context.style}
          maxLength={80}
          placeholder="minimalist, Scandinavian, cozy..."
          onChange={(e) => onContext({ style: e.target.value })}
        />
      </div>
      <div className="field">
        <label htmlFor="rc-notes">Notes for the AI review ({context.notes.length}/500)</label>
        <textarea
          id="rc-notes"
          value={context.notes}
          maxLength={500}
          placeholder="Anything the reviewer should know"
          onChange={(e) => onContext({ notes: e.target.value })}
        />
      </div>
      <div className="field">
        <label htmlFor="rc-units">Display units</label>
        <select id="rc-units" value={plan.unitsDisplay} onChange={(e) => onUnits(e.target.value as DisplayUnits)}>
          <option value="cm">Centimetres</option>
          <option value="m">Metres</option>
          <option value="ft_in">Feet and inches</option>
        </select>
      </div>
      </details>
    </section>
  );
}