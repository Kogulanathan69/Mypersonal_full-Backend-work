import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { AppError } from '../../core/api/app-error';
import { CustomerApi } from './customer-api';
import { GenerationPage } from './generation/generation-page';
import { LandPage } from './land/land-page';
import { RequirementsPage } from './requirements/requirements-page';

const notFound = () => throwError(() => new AppError({ kind: 'not-found', status: 404, message: 'Not found.' }));

describe('customer planning prerequisite states', () => {
  it('explains a missing land interpretation instead of showing a generic load failure', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: CustomerApi, useValue: { getLand: () => of(null) } }] });
    const fixture = TestBed.createComponent(LandPage);
    fixture.componentRef.setInput('id', 'project-1'); fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No land interpretation yet');
    expect(fixture.nativeElement.textContent).toContain('Create / enter boundary');
  });

  it('explains that a missing requirements revision cannot be fabricated', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: CustomerApi, useValue: { getRequirements: () => of(null) } }] });
    const fixture = TestBed.createComponent(RequirementsPage);
    fixture.componentRef.setInput('id', 'project-1'); fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Requirements have not been created');
  });

  it('identifies each missing generation prerequisite without requesting layout generation', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: CustomerApi, useValue: { getLand: () => of(null), getRequirements: notFound } }] });
    const fixture = TestBed.createComponent(GenerationPage);
    fixture.componentRef.setInput('id', 'project-1'); fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Planning prerequisites are incomplete');
  });
});
