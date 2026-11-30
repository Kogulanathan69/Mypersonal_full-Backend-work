import { Dialog } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { Observable, firstValueFrom, take } from 'rxjs';
import { AppError } from '../../core/api/app-error';
import { ToastService } from '../../core/feedback/toast.service';
import { toAppError } from '../../core/http/error-mapping';
import { Badge, BadgeTone } from '../../shared/ui/badge/badge';
import { Button } from '../../shared/ui/button/button';
import { ConfirmService } from '../../shared/ui/dialog/confirm.service';
import { Skeleton } from '../../shared/ui/skeleton/skeleton';
import { EmptyState } from '../../shared/ui/states/empty-state';
import { ErrorState } from '../../shared/ui/states/error-state';
import { AdminApi, CatalogueVersion } from './admin-api';
import { AdminFailure } from './admin-failure';
import {
  CatalogueDraftDialog,
  CatalogueDraftResult,
  CataloguePublishDialog,
  CatalogueViewDialog,
} from './catalogue-dialogs';
import { createLoader } from './loader';

const STATUS_TONE: Record<string, BadgeTone> = {
  DRAFT: 'neutral',
  PUBLISHED: 'success',
  RETIRED: 'warning',
};

/** Requirement catalogue versions: product preferences, not regulations. */
@Component({
  selector: 'bm-admin-catalogue',
  imports: [AdminFailure, Badge, Button, EmptyState, ErrorState, Skeleton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
      <div>
        <h1 class="text-3xl leading-tight font-semibold text-text">Requirement catalogue</h1>
        <p class="mt-2 max-w-2xl text-muted">
          Versioned room and finish preferences used when a customer plans a home. These are product
          preferences, <strong class="text-text">not regulations</strong>.
        </p>
      </div>
      <button bmButton type="button" [disabled]="busy()" (click)="createDraft()">New draft</button>
    </header>

    <bm-admin-failure class="mt-6 block" [error]="failure()" (reload)="reload()" />

    <div class="mt-6">
      @if (view.error(); as loadError) {
        <bm-error-state [error]="loadError" (retry)="view.load()" />
      } @else if (view.loading() && !view.data()) {
        <bm-skeleton [lines]="6" />
      } @else if (view.data(); as versions) {
        @if (versions.length === 0) {
          <bm-empty-state
            title="No catalogue versions"
            message="Create a draft to start."
            icon="file-text"
          />
        } @else {
          <ul class="flex flex-col gap-4">
            @for (v of versions; track v.version) {
              <li class="surface-card p-5">
                <div class="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 class="text-lg font-semibold text-text">{{ v.version }}</h2>
                    <p class="text-xs text-muted">
                      {{ v.provenance }} · created {{ v.createdAtUtc.slice(0, 10) }}
                      @if (v.effectiveFromUtc) {
                        · effective {{ v.effectiveFromUtc.slice(0, 10) }}
                      }
                      @if (v.retiredAtUtc) {
                        · retired {{ v.retiredAtUtc.slice(0, 10) }}
                      }
                    </p>
                  </div>
                  <bm-badge [tone]="tone(v.status)">{{ v.status }}</bm-badge>
                </div>
                <div class="mt-4 flex flex-wrap gap-2">
                  <button
                    bmButton
                    size="sm"
                    variant="secondary"
                    type="button"
                    [attr.aria-label]="'View document for ' + v.version"
                    (click)="viewDocument(v.version)"
                  >
                    View document
                  </button>
                  @if (v.status === 'DRAFT') {
                    <button
                      bmButton
                      size="sm"
                      type="button"
                      [disabled]="busy()"
                      [attr.aria-label]="'Publish ' + v.version"
                      (click)="publish(v)"
                    >
                      Publish
                    </button>
                  }
                  @if (v.status === 'PUBLISHED') {
                    <button
                      bmButton
                      size="sm"
                      variant="danger"
                      type="button"
                      [disabled]="busy()"
                      [attr.aria-label]="'Retire ' + v.version"
                      (click)="retire(v)"
                    >
                      Retire
                    </button>
                  }
                </div>
              </li>
            }
          </ul>
        }
      }
    </div>
  `,
})
export class AdminCataloguePage implements OnInit {
  private readonly admin = inject(AdminApi);
  private readonly dialog = inject(Dialog);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);

  protected readonly busy = signal(false);
  protected readonly failure = signal<AppError | null>(null);
  protected readonly view = createLoader(() => this.admin.catalogues());

  ngOnInit(): void {
    this.view.load();
  }

  protected tone(status: string): BadgeTone {
    return STATUS_TONE[status] ?? 'neutral';
  }

  protected reload(): void {
    this.failure.set(null);
    this.view.load();
  }

  protected async createDraft(): Promise<void> {
    const ref = this.dialog.open<CatalogueDraftResult>(CatalogueDraftDialog, {
      ariaLabelledBy: 'catalogue-draft-title',
      restoreFocus: true,
      backdropClass: 'bm-dialog-backdrop',
    });
    const result = await firstValueFrom(ref.closed);
    if (!result) return;
    this.run(this.admin.createCatalogueDraft(result), `Draft ${result.version} created`);
  }

  protected viewDocument(version: string): void {
    this.admin
      .catalogue(version)
      .pipe(take(1))
      .subscribe({
        next: (detail) =>
          this.dialog.open(CatalogueViewDialog, {
            data: { version, document: detail.document },
            ariaLabelledBy: 'catalogue-view-title',
            restoreFocus: true,
            backdropClass: 'bm-dialog-backdrop',
          }),
        error: (e: unknown) => this.failure.set(toAppError(e)),
      });
  }

  protected async publish(v: CatalogueVersion): Promise<void> {
    const ref = this.dialog.open<string>(CataloguePublishDialog, {
      data: { version: v.version },
      ariaLabelledBy: 'catalogue-publish-title',
      restoreFocus: true,
      backdropClass: 'bm-dialog-backdrop',
    });
    const effective = await firstValueFrom(ref.closed);
    if (effective === undefined) return;
    this.run(
      this.admin.transitionCatalogue(v.version, 'publish', v.rowVersion, effective || undefined),
      `${v.version} published`,
    );
  }

  protected async retire(v: CatalogueVersion): Promise<void> {
    const ok = await this.confirm.confirm({
      title: `Retire ${v.version}?`,
      message: 'A retired version stops being used for new planning. It cannot be published again.',
      confirmLabel: 'Retire version',
      tone: 'danger',
    });
    if (!ok) return;
    this.run(
      this.admin.transitionCatalogue(v.version, 'retire', v.rowVersion),
      `${v.version} retired`,
    );
  }

  private run(action: Observable<unknown>, success: string): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.failure.set(null);
    action.pipe(take(1)).subscribe({
      next: () => {
        this.busy.set(false);
        this.toast.success(success);
        this.view.load();
      },
      error: (e: unknown) => {
        this.busy.set(false);
        this.failure.set(toAppError(e));
      },
    });
  }
}
