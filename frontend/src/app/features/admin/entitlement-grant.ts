import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ToastService } from '../../core/feedback/toast.service';
import { createSubmitState } from '../../shared/forms/submit-state';
import { Button } from '../../shared/ui/button/button';
import { FormField } from '../../shared/ui/form-field/form-field';
import { BmInput } from '../../shared/ui/form-field/input.directive';
import { AdminApi, AdminEntitlement } from './admin-api';
import { AdminFailure } from './admin-failure';
import { createLoader } from './loader';

/** Grant a plan to one account. Test-mode payments are not involved: this is an admin decision. */
@Component({
  selector: 'bm-entitlement-grant',
  imports: [ReactiveFormsModule, AdminFailure, BmInput, Button, FormField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 id="entitlement-heading" class="text-lg font-semibold text-text">
      Plan and report credits
    </h2>
    <p class="mt-1 text-sm text-muted">
      Grant a plan to this account. Credits and days default to the plan; override them only when
      needed. The grant is recorded in the audit log.
    </p>

    @if (granted(); as g) {
      <p class="mt-4 text-success" role="status">
        Granted {{ g.planCode }}: {{ g.status }},
        {{
          g.unlimited ? 'unlimited downloads' : (g.remainingReportCredits ?? 0) + ' report credits'
        }}
        @if (g.expiresAtUtc) {
          , valid until {{ g.expiresAtUtc.slice(0, 10) }}
        }
        .
      </p>
    }

    <bm-admin-failure
      class="mt-4 block"
      heading="The plan was not granted"
      [error]="submit$.error()"
      (reload)="submit$.reset()"
    />

    <form [formGroup]="form" (ngSubmit)="grant()" novalidate class="mt-4 grid gap-5 md:grid-cols-2">
      <bm-form-field label="Plan" [control]="form.controls.planCode" [required]="true">
        <select bmInput formControlName="planCode">
          <option value="">Choose a plan</option>
          @for (p of plans(); track p.code) {
            <option [value]="p.code">{{ p.name }} ({{ p.code }})</option>
          }
        </select>
      </bm-form-field>
      <bm-form-field
        label="Report credits"
        [control]="form.controls.remainingReportCredits"
        hint="Leave empty to use the plan's credits."
      >
        <input bmInput type="number" min="0" step="1" formControlName="remainingReportCredits" />
      </bm-form-field>
      <bm-form-field
        label="Duration in days"
        [control]="form.controls.durationDays"
        hint="1 to 3650. Leave empty to use the plan's duration."
      >
        <input bmInput type="number" min="1" max="3650" step="1" formControlName="durationDays" />
      </bm-form-field>
      <bm-form-field label="Reason" [control]="form.controls.reason">
        <input bmInput type="text" maxlength="500" formControlName="reason" autocomplete="off" />
      </bm-form-field>
      <div class="md:col-span-2">
        <button bmButton type="submit" [loading]="submit$.pending()">Grant plan</button>
      </div>
    </form>
  `,
})
export class EntitlementGrant implements OnInit {
  /** The account that receives the plan. */
  readonly userId = input.required<string>();
  private readonly admin = inject(AdminApi);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder).nonNullable;

  private readonly planLoader = createLoader(() => this.admin.plans());
  protected readonly plans = computed(() => this.planLoader.data() ?? []);

  protected readonly form = this.fb.group({
    planCode: ['', [Validators.required]],
    remainingReportCredits: this.fb.control<number | null>(null, [Validators.min(0)]),
    durationDays: this.fb.control<number | null>(null, [Validators.min(1), Validators.max(3650)]),
    reason: ['', [Validators.maxLength(500)]],
  });
  protected readonly submit$ = createSubmitState();
  protected readonly granted = signal<AdminEntitlement | null>(null);

  ngOnInit(): void {
    this.planLoader.load();
  }

  protected grant(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    this.granted.set(null);
    this.submit$.run(
      () =>
        this.admin.grantEntitlement(this.userId(), {
          planCode: v.planCode,
          ...(v.remainingReportCredits === null
            ? {}
            : { remainingReportCredits: v.remainingReportCredits }),
          ...(v.durationDays === null ? {} : { durationDays: v.durationDays }),
          ...(v.reason.trim() ? { reason: v.reason.trim() } : {}),
        }),
      (entitlement) => {
        this.granted.set(entitlement);
        this.toast.success('Plan granted');
      },
    );
  }
}
