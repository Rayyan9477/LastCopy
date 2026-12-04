import type { IntakeInput } from '../../worker/protocol.ts';
import { IntakeHost } from '../../worker/host.ts';

export function browserIntake(input: IntakeInput) {
  return new IntakeHost().read(input);
}
