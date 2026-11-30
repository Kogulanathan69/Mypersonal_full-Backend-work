import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subscription, timer } from 'rxjs';
import { createSubmitState } from '../../shared/forms/submit-state';
import { Button } from '../../shared/ui/button/button';
import { FormAlert } from '../../shared/ui/form-alert/form-alert';
import { FormField } from '../../shared/ui/form-field/form-field';
import { BmInput } from '../../shared/ui/form-field/input.directive';
import { PasswordInput } from '../../shared/ui/password-input/password-input';
import { authAlert } from './auth-messages';
import {
  EmailOtpApi,
  OTP_EXPIRY_MINUTES,
  OTP_LENGTH,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_COOLDOWN_SECONDS,
} from './email-otp-api';

type Step = 'credentials' | 'code' | 'done';

/**
 * Verify an email address with a six-digit code. This is not a second sign-in page: it only proves the
 * address. It asks for the account password because the server requires it for this anonymous call,
 * and its wording never reveals whether an account exists.
 */
@Component({
  selector: 'bm-verify-code',
  imports: [ReactiveFormsModule, RouterLink, Button, FormAlert, FormField, BmInput, PasswordInput],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1 class="text-2xl text-text">Verify your email</h1>
    @switch (step()) {
      @case ('credentials') {
        <p class="mt-1 text-sm text-muted">
          Enter the email and password of your account and we will send a {{ length }}-digit code.
        </p>
        @if (sendAlert(); as a) {
          <bm-form-alert
            class="mt-5"
            [tone]="a.tone"
            [heading]="a.heading"
            [message]="a.message"
            [reference]="a.reference"
          />
        }
        <form
          [formGroup]="credentials"
          (ngSubmit)="send(false)"
          novalidate
          class="mt-6 flex flex-col gap-5"
        >
          <bm-form-field label="Email" [control]="credentials.controls.email" [required]="true">
            <input
              bmInput
              type="email"
              formControlName="email"
              autocomplete="username"
              inputmode="email"
            />
          </bm-form-field>
          <bm-form-field
            label="Password"
            [control]="credentials.controls.password"
            [required]="true"
          >
            <bm-password-input formControlName="password" autocomplete="current-password" />
          </bm-form-field>
          <button bmButton type="submit" [block]="true" [loading]="sending.pending()">
            Send code
          </button>
        </form>
      }
      @case ('code') {
        <bm-form-alert
          class="mt-5"
          tone="success"
          heading="Check your email"
          [message]="
            'If an eligible account exists, we have sent a ' +
            length +
            '-digit code to that email. It expires after ' +
            expiry +
            ' minutes.'
          "
        />
        @if (verifyAlert(); as a) {
          <bm-form-alert
            class="mt-5"
            [tone]="a.tone"
            [heading]="a.heading"
            [message]="a.message"
            [reference]="a.reference"
          />
        }
        @if (wrongCode()) {
          <bm-form-alert
            class="mt-5"
            tone="error"
            heading="That code did not work"
            [message]="
              'Check the code and try again. A code allows ' +
              maxAttempts +
              ' tries and expires after ' +
              expiry +
              ' minutes. You can ask for a new one below.'
            "
          />
        }
        <form
          [formGroup]="codeForm"
          (ngSubmit)="verify()"
          novalidate
          class="mt-6 flex flex-col gap-5"
        >
          <bm-form-field
            label="Verification code"
            [control]="codeForm.controls.code"
            [required]="true"
            [hint]="'The ' + length + ' digits from the email.'"
          >
            <input
              bmInput
              type="text"
              formControlName="code"
              inputmode="numeric"
              autocomplete="one-time-code"
              [attr.maxlength]="length"
              spellcheck="false"
            />
          </bm-form-field>
          <button bmButton type="submit" [block]="true" [loading]="verifying.pending()">
            Verify email
          </button>
        </form>
        <p class="mt-5 text-center text-sm text-muted">
          @if (cooldown() > 0) {
            You can ask for a new code in
            <span class="tabular-nums">{{ cooldown() }}</span> seconds.
          } @else {
            <button
              type="button"
              class="text-accent underline"
              [disabled]="sending.pending()"
              (click)="send(true)"
            >
              Send a new code
            </button>
          }
        </p>
      }
      @case ('done') {
        <bm-form-alert
          class="mt-5"
          tone="success"
          heading="Email verified"
          message="Thank you. You can now sign in."
        />
        <a class="mt-6 inline-block" bmButton routerLink="/auth/sign-in">Go to sign in</a>
      }
    }
    @if (step() !== 'done') {
      <p class="mt-6 text-center text-sm"><a routerLink="/auth/sign-in">Back to sign in</a></p>
    }
  `,
})
export class VerifyCode {
  private readonly api = inject(EmailOtpApi);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder).nonNullable;

  protected readonly length = OTP_LENGTH;
  protected readonly expiry = OTP_EXPIRY_MINUTES;
  protected readonly maxAttempts = OTP_MAX_ATTEMPTS;

  protected readonly step = signal<Step>('credentials');
  protected readonly cooldown = signal(0);
  private readonly notVerified = signal(false);
  private challengeId = '';
  private ticking: Subscription | null = null;

  protected readonly credentials = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
  });
  protected readonly codeForm = this.fb.group({
    code: ['', [Validators.required, Validators.pattern(new RegExp(`^[0-9]{${OTP_LENGTH}}$`))]],
  });
  protected readonly sending = createSubmitState();
  protected readonly verifying = createSubmitState();

  protected readonly sendAlert = computed(() => {
    const e = this.sending.error();
    return e ? authAlert(e, 'verify') : null;
  });
  /** The server answers every failed attempt the same way: a 400, with nothing about why. */
  protected readonly wrongCode = computed(() => {
    const e = this.verifying.error();
    return this.notVerified() || (!!e && (e.kind === 'validation' || e.status === 400));
  });
  protected readonly verifyAlert = computed(() => {
    const e = this.verifying.error();
    return e && !this.wrongCode() ? authAlert(e, 'verify') : null;
  });

  protected send(resend: boolean): void {
    this.credentials.markAllAsTouched();
    if (this.credentials.invalid) return;
    const { email, password } = this.credentials.getRawValue();
    this.sending.run(
      () => this.api.send(email, password, resend),
      (reply) => {
        this.challengeId = reply.challengeId;
        this.step.set('code');
        this.notVerified.set(false);
        this.verifying.reset();
        this.codeForm.reset({ code: '' });
        this.startCooldown();
      },
    );
  }

  protected verify(): void {
    this.codeForm.markAllAsTouched();
    if (this.codeForm.invalid) return;
    const { email, password } = this.credentials.getRawValue();
    this.notVerified.set(false);
    this.verifying.run(
      () => this.api.verify(email, password, this.challengeId, this.codeForm.controls.code.value),
      (verified) => (verified ? this.step.set('done') : this.notVerified.set(true)),
    );
  }

  private startCooldown(): void {
    this.ticking?.unsubscribe();
    this.cooldown.set(OTP_RESEND_COOLDOWN_SECONDS);
    this.ticking = timer(1000, 1000)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        const left = this.cooldown() - 1;
        this.cooldown.set(Math.max(0, left));
        if (left <= 0) this.ticking?.unsubscribe();
      });
  }
}
