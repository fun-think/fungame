import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import { meleeAttackTokens } from "../ai/attackTokens";
import { activeEnemyPositions } from "./enemyPositions";
import { WAVE_FLOW } from "../config/gameplay";
import { ENEMY_CONFIGS } from "../config/enemies";
import { EnemyActor } from "./EnemyActor";
import type {
  EnemyCategory,
  EnemyDeathInfo,
  EnemyManagerHandle,
  EnemySpawnRequest,
} from "./enemyTypes";

interface EnemyRecord extends EnemySpawnRequest {
  id: number;
}

interface EnemyManagerProps {
  onEnemyDeath?: (info: EnemyDeathInfo) => void;
}

export const EnemyManager = forwardRef<EnemyManagerHandle, EnemyManagerProps>(function EnemyManager(
  { onEnemyDeath },
  ref,
) {
  const [records, setRecords] = useState<EnemyRecord[]>([]);
  const recordsRef = useRef<EnemyRecord[]>([]);
  const nextId = useRef(1);
  const counts = useRef({ wave: 0, boss: 0 });
  const deathCallback = useRef(onEnemyDeath);
  deathCallback.current = onEnemyDeath;

  useEffect(() => {
    meleeAttackTokens.reset();
    activeEnemyPositions.clear();
    recordsRef.current = [];
    counts.current = { wave: 0, boss: 0 };
    setRecords([]);
  }, []);

  const handleEnemyDeath = useCallback((info: EnemyDeathInfo): void => {
    const exists = recordsRef.current.some((record) => record.id === info.id);
    if (!exists) return;
    recordsRef.current = recordsRef.current.filter((record) => record.id !== info.id);
    counts.current[info.category] = Math.max(0, counts.current[info.category] - 1);
    setRecords(recordsRef.current);
    deathCallback.current?.(info);
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      spawn(request: EnemySpawnRequest): boolean {
        const config = ENEMY_CONFIGS[request.kind];
        if (!config) return false;
        const limit =
          request.category === "boss" ? WAVE_FLOW.maxBossEnemies : WAVE_FLOW.maxWaveEnemies;
        if (counts.current[request.category] >= limit) return false;
        const record: EnemyRecord = {
          ...request,
          id: nextId.current++,
        };
        counts.current[request.category] += 1;
        recordsRef.current = [...recordsRef.current, record];
        setRecords(recordsRef.current);
        return true;
      },
      clearAll(category?: EnemyCategory): void {
        if (category) {
          recordsRef.current = recordsRef.current.filter((record) => record.category !== category);
          counts.current[category] = 0;
        } else {
          recordsRef.current = [];
          counts.current = { wave: 0, boss: 0 };
        }
        setRecords(recordsRef.current);
      },
      getAliveCount(category?: EnemyCategory): number {
        if (category) return counts.current[category];
        return counts.current.wave + counts.current.boss;
      },
    }),
    [],
  );

  return (
    <>
      {records.map((record) => (
        <EnemyActor
          key={record.id}
          id={record.id}
          request={record}
          onDeath={handleEnemyDeath}
        />
      ))}
    </>
  );
});
