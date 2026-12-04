import type { SubjectAttendanceSummary } from '@shared/types/domain';
import type { ProgressRingTone } from '../components/ui/progress-ring';

export function calculateAttendanceMetrics(
  attended: number,
  totalHeld: number,
  targetPercentage: number,
) {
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

  const percentage = Math.round((safeAttended / safeTotal) * 100 * 100) / 100;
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

export function getAttendanceRingTone(item: SubjectAttendanceSummary): ProgressRingTone {
  if (item.totalHeld === 0) return 'brand';
  if (item.isBelowTarget) {
    return item.targetPercentage - item.percentage > 6 ? 'danger' : 'warning';
  }
  return item.classesCanMiss === 0 ? 'warning' : 'success';
}

export function getAttendanceHumanSentence(item: SubjectAttendanceSummary): string {
  if (item.totalHeld === 0) {
    return 'No classes logged yet — mark today below.';
  }
  if (item.isBelowTarget) {
    if (item.classesMustAttend === -1) {
      return '100% target cannot be reached after an absence.';
    }
    return `Attend the next ${item.classesMustAttend} class${
      item.classesMustAttend === 1 ? '' : 'es'
    } to reach ${item.targetPercentage}%.`;
  }
  if (item.classesCanMiss === 0) {
    return `Right on ${item.targetPercentage}% — avoid missing the next class.`;
  }
  return `You can miss ${item.classesCanMiss} more class${
    item.classesCanMiss === 1 ? '' : 'es'
  }.`;
}
