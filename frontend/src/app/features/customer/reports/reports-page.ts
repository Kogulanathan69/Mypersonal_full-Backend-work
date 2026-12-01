import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { AppError } from '../../../core/api/app-error';
import { Button } from '../../../shared/ui/button/button';
import { FormAlert } from '../../../shared/ui/form-alert/form-alert';
import { ErrorState } from '../../../shared/ui/states/error-state';
import { Skeleton } from '../../../shared/ui/skeleton/skeleton';
import { CustomerApi, ProjectReport } from '../customer-api';

/** A report download the plan does not cover answers 402 (`ENTITLEMENT_REQUIRED` on develop). */
export const isEntitlementRequired = (error: AppError): boolean =>
  error.status === 402 || error.code === 'ENTITLEMENT_REQUIRED';

@Component({
  selector: 'bm-reports-page',
  imports: [DatePipe, RouterLink, Button, FormAlert, ErrorState, Skeleton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a [routerLink]="['/app/projects', id()]" class="text-sm">Back to project</a>
    <header class="mt-5 border-b border-border pb-6">
      <h1 class="text-3xl text-text">Project reports</h1>
      <p class="mt-2 max-w-3xl text-muted">
        Download server-generated preliminary planning reports. These are not certified
        architectural documents.
      </p>
    </header>
    @if (loading()) {
      <div class="mt-8"><bm-skeleton height="18rem" /></div>
    } @else if (error(); as failure) {
      <div class="mt-8"><bm-error-state [error]="failure" (retry)="load()" /></div>
    } @else if (reports().length === 0) {
      <p class="mt-8 border-y border-border py-6 text-muted">
        No reports have been requested for this project.
      </p>
    } @else {
      @if (needsPlan()) {
        <div class="mt-6">
          <bm-form-alert
            tone="warning"
            heading="A plan with report credits is needed"
            message="Your current plan has no report credits left, so this report cannot be downloaded yet. Nothing was charged."
          />
          <a class="mt-3 inline-block" bmButton size="sm" routerLink="/app/plans"
            >See plans and credits</a
          >
        </div>
      }
      @if (downloadError(); as message) {
        <bm-form-alert
          class="mt-6"
          tone="error"
          heading="The report could not be downloaded"
          [message]="message"
        />
      }
      <div class="mt-8 divide-y divide-border border-y border-border">
        @for (report of reports(); track report.reportId) {
          <article class="flex flex-wrap items-center justify-between gap-4 py-4">
            <div>
              <p class="font-medium text-text">Planning report</p>
              <p class="mt-1 text-sm text-muted">
                {{ report.status }} · requested {{ report.requestedAtUtc | date: 'medium' }}
              </p>
            </div>
            <button
              bmButton
              variant="secondary"
              size="sm"
              type="button"
              [disabled]="report.status !== 'Ready'"
              [loading]="downloading() === report.reportId"
              (click)="download(report)"
            >
              Download PDF
            </button>
          </article>
        }
      </div>
    }
  `,
})
export class ReportsPage {
  readonly id = input.required<string>();
  private readonly api = inject(CustomerApi);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly reports = signal<readonly ProjectReport[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<AppError | null>(null);
  protected readonly downloading = signal<string | null>(null);
  protected readonly needsPlan = signal(false);
  protected readonly downloadError = signal<string | null>(null);

  constructor() {
    queueMicrotask(() => this.load());
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api
      .listReports(this.id())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (r) => {
          this.reports.set(r);
          this.loading.set(false);
        },
        error: (e: AppError) => {
          this.error.set(e);
          this.loading.set(false);
        },
      });
  }

  protected download(report: ProjectReport): void {
    this.downloading.set(report.reportId);
    this.needsPlan.set(false);
    this.downloadError.set(null);
    this.api
      .downloadReport(this.id(), report.reportId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (blob) => {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `buildmind-report-${report.reportId}.pdf`;
          a.click();
          URL.revokeObjectURL(url);
          this.downloading.set(null);
        },
        error: (e: AppError) => {
          this.downloading.set(null);
          if (isEntitlementRequired(e)) this.needsPlan.set(true);
          else this.downloadError.set(e.message);
        },
      });
  }
}
