import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { AppError } from '../../core/api/app-error';
import { Button } from '../../shared/ui/button/button';
import { FormAlert } from '../../shared/ui/form-alert/form-alert';

export interface FailureView {
  readonly heading: string;
  readonly message: string;
  /** The record moved on since it was loaded: offer Reload and never retry automatically. */
  readonly reloadable: boolean;
}

/** Plain-language wording for the backend's machine codes (develop AdministrationStore). */
const KNOWN: Readonly<Record<string, Omit<FailureView, 'reloadable'> & { reloadable?: boolean }>> =
  {
    STALE_PROPOSAL: {
      heading: 'The live record changed',
      message:
        'This proposal is now marked Stale and nothing was applied. Ask the staff member to submit it again.',
      reloadable: true,
    },
    STALE_PROPOSAL_VERSION: { heading: 'This changed since you opened it', message: '' },
    PROPOSAL_NOT_PENDING: {
      heading: 'Already reviewed',
      message: 'This proposal was already approved, rejected or withdrawn.',
      reloadable: true,
    },
    CANNOT_REVIEW_OWN_PROPOSAL: {
      heading: 'Not allowed',
      message: 'You cannot review a proposal that you submitted.',
    },
    STALE_TASK_VERSION: { heading: 'This changed since you opened it', message: '' },
    TASK_TRANSITION_NOT_ALLOWED: {
      heading: 'That status change is not allowed',
      message: 'The task cannot move to that status from where it is now.',
      reloadable: true,
    },
    ESCALATION_REASON_REQUIRED: {
      heading: 'A reason is required',
      message: 'Add a note that explains why the task is escalated.',
    },
    ASSIGNEE_NOT_IN_MODULE: {
      heading: 'Assignee cannot take this task',
      message: 'The assignee does not have view access to that module.',
    },
    PROJECT_NOT_FOUND: { heading: 'Project not found', message: 'No project has that id.' },
    TASK_INVALID: {
      heading: 'Check the task',
      message: 'The title, assignee and module are required.',
    },
    STALE_POLICY_VERSION: { heading: 'This changed since you opened it', message: '' },
    POLICY_KEY_INVALID: {
      heading: 'Invalid policy key',
      message:
        'Use 3 to 64 lowercase letters, digits, dots, dashes or underscores, starting with a letter or digit.',
    },
    POLICY_VALUE_INVALID: {
      heading: 'Invalid policy value',
      message: 'The value must be valid JSON within the size limit.',
    },
  };

/** Turns an AppError from an admin write into a heading, a message and whether Reload applies. */
export function failureView(error: AppError, fallbackHeading: string): FailureView {
  const known = error.code ? KNOWN[error.code] : undefined;
  if (known) {
    const stale = known.message === '';
    return {
      heading: known.heading,
      message: stale ? 'Reload to see the latest state, then try again.' : known.message,
      reloadable: stale || known.reloadable === true,
    };
  }
  if (error.kind === 'conflict') {
    return {
      heading: 'This changed since you opened it',
      message: 'Reload to see the latest state, then try again.',
      reloadable: true,
    };
  }
  return { heading: fallbackHeading, message: error.message, reloadable: false };
}

/** Failure alert for an admin write, with Reload when the record is stale. */
@Component({
  selector: 'bm-admin-failure',
  imports: [Button, FormAlert],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (view(); as v) {
      <bm-form-alert
        [heading]="v.heading"
        [message]="v.message"
        [reference]="error()?.correlationId"
      />
      @if (v.reloadable) {
        <button bmButton class="mt-3" variant="secondary" type="button" (click)="reload.emit()">
          Reload
        </button>
      }
    }
  `,
})
export class AdminFailure {
  readonly error = input<AppError | null>(null);
  readonly heading = input('The change was not saved');
  readonly reload = output<void>();

  protected readonly view = computed(() => {
    const e = this.error();
    return e ? failureView(e, this.heading()) : null;
  });
}
