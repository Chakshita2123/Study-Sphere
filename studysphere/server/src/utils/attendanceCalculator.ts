export interface AttendanceCalcInput {
  attended: number;
  totalHeld: number;
  targetPercentage: number;
}

export interface AttendanceCalcResult {
  attended: number;
  totalHeld: number;
  targetPercentage: number;
  percentage: number;
  classesCanMiss: number;
  /**
   * Number of consecutive classes required to reach targetPercentage.
   * Returns -1 if targetPercentage is 100 and at least one class was already missed.
   */
  classesMustAttend: number;
  isBelowTarget: boolean;
}

/**
 * Pure attendance math calculator.
 * - "classes you can still miss": max x >= 0 such that attended / (totalHeld + x) >= target / 100
 * - "classes you must attend": min y >= 0 such that (attended + y) / (totalHeld + y) >= target / 100
 */
export function calculateAttendanceMetrics({
  attended,
  totalHeld,
  targetPercentage,
}: AttendanceCalcInput): AttendanceCalcResult {
  const safeAttended = Math.max(0, Math.floor(attended));
  const safeTotal = Math.max(safeAttended, Math.floor(totalHeld));
  const target = Math.min(100, Math.max(1, targetPercentage));

  if (safeTotal === 0) {
    return {
      attended: 0,
      totalHeld: 0,
      targetPercentage: target,
      percentage: 0,
      classesCanMiss: 0,
      classesMustAttend: 0,
      isBelowTarget: false,
    };
  }

  const rawPct = (safeAttended / safeTotal) * 100;
  const percentage = Math.round(rawPct * 100) / 100;
  const isBelowTarget = safeAttended * 100 < target * safeTotal;

  if (!isBelowTarget) {
    let classesCanMiss = Math.max(
      0,
      Math.floor((safeAttended * 100) / target - safeTotal + 1e-9),
    );
    while (safeAttended * 100 < target * (safeTotal + classesCanMiss) && classesCanMiss > 0) {
      classesCanMiss -= 1;
    }

    return {
      attended: safeAttended,
      totalHeld: safeTotal,
      targetPercentage: target,
      percentage,
      classesCanMiss,
      classesMustAttend: 0,
      isBelowTarget: false,
    };
  }

  if (target >= 100) {
    return {
      attended: safeAttended,
      totalHeld: safeTotal,
      targetPercentage: target,
      percentage,
      classesCanMiss: 0,
      classesMustAttend: -1,
      isBelowTarget: true,
    };
  }

  const numerator = target * safeTotal - 100 * safeAttended;
  const denominator = 100 - target;
  let classesMustAttend = Math.max(1, Math.ceil(numerator / denominator - 1e-9));
  while ((safeAttended + classesMustAttend) * 100 < target * (safeTotal + classesMustAttend)) {
    classesMustAttend += 1;
  }

  return {
    attended: safeAttended,
    totalHeld: safeTotal,
    targetPercentage: target,
    percentage,
    classesCanMiss: 0,
    classesMustAttend,
    isBelowTarget: true,
  };
}
