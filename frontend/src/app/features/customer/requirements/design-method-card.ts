import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AppError } from '../../../core/api/app-error';
import { Button } from '../../../shared/ui/button/button';
import { FormAlert } from '../../../shared/ui/form-alert/form-alert';
import { CustomerApi, RequirementsCatalogue, RequirementsSnapshot } from '../customer-api';
import { methodWording } from './design-method';

/**
 * Chooses how the layout is made (AI-assisted or manual). Before the first requirements revision exists
 * the choice travels with the first save. After that it is saved on its own with
 * `PUT /projects/{id}/design-method`, bound to the revision on screen.
 */
@Component({
  selector: 'bm-design-method-card',
  imports: [Button, FormAlert],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (catalogue().designMethodPolicyAvailable && catalogue().designMethods.length) {
      <fieldset class="mt-9" [disabled]="saving()">
        <legend class="text-xl text-text">
          How should the layout be made?
          @if (catalogue().designMethodRequired) {
            <span class="ml-2 text-sm text-muted">Required</span>
          }
        </legend>
        <div class="mt-4 divide-y divide-border border-y border-border">
          @for (method of catalogue().designMethods; track method) {
            <label class="flex cursor-pointer items-start gap-4 py-4">
              <input
                class="mt-1"
                type="radio"
                name="design-method"
                [value]="method"
                [checked]="value() === method"
                (change)="choose(method)"
              />
              <span>
                <span class="block text-text">{{ wording(method).label }}</span>
                <span class="mt-1 block text-sm text-muted">{{ wording(method).help }}</span>
              </span>
            </label>
          }
        </div>
        @if (snapshot(); as current) {
          <div class="mt-4 flex flex-wrap items-center gap-4">
            <button
              bmButton
              type="button"
              variant="secondary"
              [disabled]="!dirty(current) || (catalogue().designMethodRequired && !value())"
              [loading]="saving()"
              (click)="save(current)"
            >
              Save design method
            </button>
            @if (savedNote()) {
              <p class="text-sm text-muted" role="status">Design method saved.</p>
            }
          </div>
        } @else {
          <p class="mt-3 text-sm text-muted">
            This is saved together with your requirements the first time you save them.
          </p>
        }
        @if (failure(); as problem) {
          <div class="mt-4">
            <bm-form-alert tone="error" [heading]="problem.heading" [message]="problem.message" />
            @if (problem.reload) {
              <button
                class="mt-3"
                bmButton
                size="sm"
                variant="secondary"
                type="button"
                (click)="reload.emit()"
              >
                Reload the latest requirements
              </button>
            }
          </div>
        }
      </fieldset>
    }
  `,
})
export class DesignMethodCard {
  readonly projectId = input.required<string>();
  readonly catalogue = input.required<RequirementsCatalogue>();
  readonly snapshot = input<RequirementsSnapshot | null>(null);
  /** The method currently chosen in the page. */
  readonly value = input<string | null>(null);

  readonly valueChange = output<string | null>();
  readonly saved = output<RequirementsSnapshot>();
  readonly reload = output<void>();

  private readonly api = inject(CustomerApi);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly saving = signal(false);
  protected readonly savedNote = signal(false);
  protected readonly failure = signal<{ heading: string; message: string; reload: boolean } | null>(
    null,
  );
  protected readonly wording = methodWording;

  protected dirty(current: RequirementsSnapshot): boolean {
    return (this.value() ?? null) !== (current.designMethod ?? null);
  }

  protected choose(method: string): void {
    this.savedNote.set(false);
    this.valueChange.emit(method);
  }

  protected save(current: RequirementsSnapshot): void {
    this.saving.set(true);
    this.savedNote.set(false);
    this.failure.set(null);
    this.api
      .saveDesignMethod(this.projectId(), {
        expectedRevisionId: current.revisionId,
        catalogueVersion: this.catalogue().version,
        designMethod: this.value(),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (snapshot) => {
          this.saving.set(false);
          this.savedNote.set(true);
          this.saved.emit(snapshot);
        },
        error: (error: AppError) => {
          this.saving.set(false);
          this.failure.set(
            error.kind === 'conflict'
              ? {
                  heading: 'This changed since you opened it',
                  message: 'Reload to see the latest requirements, then choose again.',
                  reload: true,
                }
              : {
                  heading: 'The design method was not saved',
                  message: error.message,
                  reload: false,
                },
          );
        },
      });
  }
}
