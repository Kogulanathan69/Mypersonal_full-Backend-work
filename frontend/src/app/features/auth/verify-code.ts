import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Button } from '../../shared/ui/button/button';
import { FormAlert } from '../../shared/ui/form-alert/form-alert';
import { FormField } from '../../shared/ui/form-field/form-field';
import { BmInput } from '../../shared/ui/form-field/input.directive';
import { PasswordInput } from '../../shared/ui/password-input/password-input';
import { EmailCodeStep } from './email-code-step';
import { OTP_LENGTH } from './email-otp-api';

type Step = 'credentials' | 'code' | 'done';

/**
 * Verify an email address with a six-digit code, for someone who did not finish when they registered.
 * This is not a second sign-in page: it only proves the address. It asks for the account password
 * because the server requires it for this anonymous call.
 */
@Component({
  selector: 'bm-verify-code',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    Button,
    FormAlert,
    FormField,
    BmInput,
    PasswordInput,
    EmailCodeStep,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1 class="text-2xl text-text">Verify your email</h1>
    @switch (step()) {
      @case ('credentials') {
        <p class="mt-1 text-sm text-muted">
          Enter the email and password of your account and we will send a {{ length }}-digit code.
        </p>
        <form
          [formGroup]="credentials"
          (ngSubmit)="start()"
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
          <button bmButton type="submit" [block]="true">Send code</button>
        </form>
      }
      @case ('code') {
        <bm-email-code-step
          [email]="credentials.controls.email.value.trim()"
          [password]="credentials.controls.password.value"
          (verified)="step.set('done')"
        />
        <p class="mt-4 text-center text-sm">
          <button type="button" class="text-accent underline" (click)="step.set('credentials')">
            Change email or password
          </button>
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
  private readonly fb = inject(FormBuilder).nonNullable;
  protected readonly length = OTP_LENGTH;
  protected readonly step = signal<Step>('credentials');
  protected readonly credentials = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
  });

  protected start(): void {
    this.credentials.markAllAsTouched();
    if (this.credentials.invalid) return;
    this.step.set('code');
  }
}
