'use client';

import { PointerEvent as ReactPointerEvent, useCallback, useRef, useState } from 'react';
import clsx from 'clsx';
import { RotateCw, Trash2 } from 'lucide-react';
import { DesignLayer, PrintArea } from '@/lib/types';
import { TshirtCanvas } from '@/components/tshirt/TshirtCanvas';

interface CanvasStageProps {
  colorHex: string;
  mockupUrl?: string | null;
  side: 'front' | 'back';
  printArea: PrintArea;
  layers: DesignLayer[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onChange: (id: string, patch: Partial<DesignLayer>) => void;
  onDelete: (id: string) => void;
  /** Called once when a drag/resize/rotate gesture ends, for undo history. */
  onCommit?: () => void;
}

type Corner = 'nw' | 'ne' | 'se' | 'sw';

interface Gesture {
  kind: 'move' | 'resize' | 'rotate';
  layerId: string;
  corner?: Corner;
  pointerId: number;
  startClientX: number;
  startClientY: number;
  startLayer: DesignLayer;
  areaWidth: number;
  areaHeight: number;
  areaCenterX: number;
  areaCenterY: number;
  startAngle: number;
}

const MIN_SIZE = 4;
const MAX_SIZE = 200;

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

/**
 * The editable t-shirt. Layers are positioned by percentage of the print area,
 * so a gesture converts pixel deltas back into percentages before updating
 * state — which keeps the design resolution independent.
 */
export function CanvasStage({
  colorHex,
  mockupUrl,
  side,
  printArea,
  layers,
  selectedId,
  onSelect,
  onChange,
  onDelete,
  onCommit,
}: CanvasStageProps) {
  const areaRef = useRef<HTMLDivElement>(null);
  const gestureRef = useRef<Gesture | null>(null);
  const [dragging, setDragging] = useState(false);

  const sideLayers = layers.filter((layer) => layer.side === side);

  const beginGesture = useCallback(
    (
      event: ReactPointerEvent,
      layer: DesignLayer,
      kind: Gesture['kind'],
      corner?: Corner,
    ) => {
      event.preventDefault();
      event.stopPropagation();

      const area = areaRef.current?.getBoundingClientRect();
      if (!area) return;

      const centerX = area.left + (layer.x / 100) * area.width;
      const centerY = area.top + (layer.y / 100) * area.height;

      gestureRef.current = {
        kind,
        corner,
        layerId: layer.id,
        pointerId: event.pointerId,
        startClientX: event.clientX,
        startClientY: event.clientY,
        startLayer: { ...layer },
        areaWidth: area.width,
        areaHeight: area.height,
        areaCenterX: centerX,
        areaCenterY: centerY,
        startAngle: (Math.atan2(event.clientY - centerY, event.clientX - centerX) * 180) / Math.PI,
      };

      (event.target as Element).setPointerCapture?.(event.pointerId);
      setDragging(true);
      onSelect(layer.id);
    },
    [onSelect],
  );

  const handlePointerMove = useCallback(
    (event: ReactPointerEvent) => {
      const gesture = gestureRef.current;
      if (!gesture || gesture.pointerId !== event.pointerId) return;
      event.preventDefault();

      const { startLayer, areaWidth, areaHeight } = gesture;
      const dxPercent = ((event.clientX - gesture.startClientX) / areaWidth) * 100;
      const dyPercent = ((event.clientY - gesture.startClientY) / areaHeight) * 100;

      if (gesture.kind === 'move') {
        onChange(gesture.layerId, {
          // A little overflow is allowed so artwork can bleed off the edge.
          x: clamp(startLayer.x + dxPercent, -20, 120),
          y: clamp(startLayer.y + dyPercent, -20, 120),
        });
        return;
      }

      if (gesture.kind === 'rotate') {
        const angle =
          (Math.atan2(event.clientY - gesture.areaCenterY, event.clientX - gesture.areaCenterX) * 180) /
          Math.PI;
        let next = startLayer.rotation + (angle - gesture.startAngle);
        // Snap to the nearest 15° when near one, which makes straight easy.
        const snapped = Math.round(next / 15) * 15;
        if (Math.abs(next - snapped) < 4) next = snapped;
        onChange(gesture.layerId, { rotation: Math.round(next) });
        return;
      }

      // Resize from a corner, keeping the centre fixed.
      const corner = gesture.corner ?? 'se';
      const signX = corner === 'ne' || corner === 'se' ? 1 : -1;
      const signY = corner === 'sw' || corner === 'se' ? 1 : -1;

      let nextWidth = startLayer.width + signX * dxPercent * 2;
      let nextHeight = startLayer.height + signY * dyPercent * 2;

      // Images keep their aspect ratio; text boxes resize freely.
      if (startLayer.type === 'image') {
        const ratio = startLayer.height / startLayer.width || 1;
        const widthDrivesIt = Math.abs(dxPercent) >= Math.abs(dyPercent);
        if (widthDrivesIt) nextHeight = nextWidth * ratio;
        else nextWidth = nextHeight / ratio;
      }

      onChange(gesture.layerId, {
        width: clamp(nextWidth, MIN_SIZE, MAX_SIZE),
        height: clamp(nextHeight, MIN_SIZE, MAX_SIZE),
      });
    },
    [onChange],
  );

  const endGesture = useCallback(
    (event: ReactPointerEvent) => {
      if (!gestureRef.current) return;
      (event.target as Element).releasePointerCapture?.(event.pointerId);
      gestureRef.current = null;
      setDragging(false);
      onCommit?.();
    },
    [onCommit],
  );

  return (
    <div
      className={clsx('relative w-full touch-none no-select', dragging && 'cursor-grabbing')}
      onPointerMove={handlePointerMove}
      onPointerUp={endGesture}
      onPointerCancel={endGesture}
    >
      <TshirtCanvas
        colorHex={colorHex}
        mockupUrl={mockupUrl}
        side={side}
        printArea={printArea}
        layers={layers}
        showPrintArea
        printAreaRef={areaRef}
        overlay={
          <>
            {/* Clicking empty canvas clears the selection. */}
            <div
              className="absolute inset-0"
              style={{ pointerEvents: 'auto' }}
              onPointerDown={() => onSelect(null)}
            />

            {sideLayers.map((layer) => {
              const isSelected = selectedId === layer.id;
              return (
                <div
                  key={layer.id}
                  className={clsx(
                    'absolute',
                    isSelected ? 'cursor-move' : 'cursor-pointer',
                  )}
                  style={{
                    left: `${layer.x}%`,
                    top: `${layer.y}%`,
                    width: `${layer.width}%`,
                    height: `${layer.height}%`,
                    transform: `translate(-50%, -50%) rotate(${layer.rotation}deg)`,
                    pointerEvents: 'auto',
                    zIndex: layer.zIndex + 10,
                  }}
                  onPointerDown={(event) => beginGesture(event, layer, 'move')}
                >
                  <div
                    className={clsx(
                      'h-full w-full rounded-[2px] border transition',
                      isSelected
                        ? 'border-brand-500 bg-brand-500/5'
                        : 'border-transparent hover:border-brand-300',
                    )}
                  />

                  {isSelected && (
                    <>
                      {(['nw', 'ne', 'se', 'sw'] as Corner[]).map((corner) => (
                        <span
                          key={corner}
                          role="presentation"
                          onPointerDown={(event) => beginGesture(event, layer, 'resize', corner)}
                          className={clsx(
                            'absolute h-3 w-3 rounded-full border-2 border-brand-500 bg-white shadow-sm',
                            corner === 'nw' && '-left-1.5 -top-1.5 cursor-nwse-resize',
                            corner === 'ne' && '-right-1.5 -top-1.5 cursor-nesw-resize',
                            corner === 'se' && '-bottom-1.5 -right-1.5 cursor-nwse-resize',
                            corner === 'sw' && '-bottom-1.5 -left-1.5 cursor-nesw-resize',
                          )}
                        />
                      ))}

                      <span
                        role="presentation"
                        onPointerDown={(event) => beginGesture(event, layer, 'rotate')}
                        title="Rotate"
                        className="absolute -top-9 left-1/2 grid h-6 w-6 -translate-x-1/2 cursor-grab place-items-center rounded-full border-2 border-brand-500 bg-white text-brand-600 shadow-sm active:cursor-grabbing"
                      >
                        <RotateCw className="h-3 w-3" />
                      </span>
                      <span className="absolute -top-9 left-1/2 -z-10 h-9 w-px -translate-x-1/2 bg-brand-500/60" />

                      <button
                        type="button"
                        title="Remove layer"
                        onPointerDown={(event) => event.stopPropagation()}
                        onClick={(event) => {
                          event.stopPropagation();
                          onDelete(layer.id);
                        }}
                        className="absolute -right-3 -top-3 grid h-6 w-6 place-items-center rounded-full border-2 border-white bg-red-500 text-white shadow-sm hover:bg-red-600"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </>
                  )}
                </div>
              );
            })}
          </>
        }
      />
    </div>
  );
}
