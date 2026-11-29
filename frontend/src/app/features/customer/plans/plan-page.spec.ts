import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { CustomerApi } from '../customer-api';
import { PlanPage } from './plan-page';

@Component({ template: '' })
class ReportsStub {}

describe('PlanPage editing', () => {
  it('offers revision-aware resizing only after a room is selected', async () => {
    const plan = {
      planId:'pl1',projectId:'p1',revisionId:'r1',versionNumber:1,geometryHash:'g',landRevisionId:'l1',requirementsRevisionId:'q1',
      geometry:{schemaVersion:'1',projectId:'p1',planId:'pl1',landRevisionId:'l1',requirementsRevisionId:'q1',coordinateSystem:{type:'Local',unit:'m',origin:{x:0,y:0},xDirection:'East',yDirection:'North'},floors:[{id:'f1',level:0,rooms:[{id:'room1',name:'Bedroom',type:'Bedroom',polygon:[{x:0,y:0},{x:4,y:0},{x:4,y:3}],wallIds:[]}],walls:[],openings:[]}]},
      validation:{validationId:'v1',validatorVersion:'1',geometryHash:'g',geometryValid:true,requirementsMatch:true,regulatoryEvidenceStatus:'Unavailable',hasBlockingIssues:false,validatedAtUtc:'2026-11-28T00:00:00Z'},confirmation:null,createdAtUtc:'2026-11-28T00:00:00Z',changeSummary:null,notice:'Preliminary',
    };
    TestBed.configureTestingModule({imports:[PlanPage],providers:[provideRouter([]),{provide:CustomerApi,useValue:{getPlan:()=>of(plan),listPlanVersions:()=>of([])}}]});
    const fixture=TestBed.createComponent(PlanPage);fixture.componentRef.setInput('id','p1');fixture.componentRef.setInput('planId','pl1');fixture.detectChanges();await fixture.whenStable();fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Preview room resize');
    (fixture.nativeElement.querySelector('polygon') as SVGElement).dispatchEvent(new MouseEvent('click',{bubbles:true}));fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Preview room resize');
  });

  it('requires explicit warning acknowledgement before applying an edit candidate', async () => {
    const plan={planId:'pl1',projectId:'p1',revisionId:'r1',versionNumber:1,geometryHash:'g',landRevisionId:'l1',requirementsRevisionId:'q1',geometry:{schemaVersion:'1',projectId:'p1',planId:'pl1',landRevisionId:'l1',requirementsRevisionId:'q1',coordinateSystem:{type:'Local',unit:'m',origin:{x:0,y:0},xDirection:'East',yDirection:'North'},floors:[{id:'f1',level:0,rooms:[{id:'room1',name:'Bedroom',type:'Bedroom',polygon:[{x:0,y:0},{x:4,y:0},{x:4,y:3}],wallIds:[]}],walls:[],openings:[]}]},validation:{validationId:'v1',validatorVersion:'1',geometryHash:'g',geometryValid:true,requirementsMatch:true,regulatoryEvidenceStatus:'Unavailable',hasBlockingIssues:false,validatedAtUtc:'2026-11-28T00:00:00Z'},confirmation:null,createdAtUtc:'2026-11-28T00:00:00Z',changeSummary:null,notice:'Preliminary'};
    const candidate={baseRevisionId:'r1',candidateGeometry:plan.geometry,candidateId:'candidate1',createdAtUtc:'2026-11-29T00:00:00Z',diagnostics:[],expiresAtUtc:'2026-11-29T01:00:00Z',geometryHash:'g2',planId:'pl1',projectId:'p1',validation:{geometryHash:'g2',geometryValid:true,hasBlockingIssues:false,regulatoryEvidenceStatus:'Unavailable',requirementsMatch:true,validatedAtUtc:'2026-11-29T00:00:00Z',validationId:'v2',validatorVersion:'1'}};
    const api={getPlan:()=>of(plan),listPlanVersions:()=>of([]),createResizeCandidate:()=>of(candidate),applyEditCandidate:vi.fn(()=>of({candidateId:'candidate1',planId:'pl1',projectId:'p1',status:'Applied',revision:null}))};
    TestBed.configureTestingModule({imports:[PlanPage],providers:[provideRouter([]),{provide:CustomerApi,useValue:api}]});
    const fixture=TestBed.createComponent(PlanPage);fixture.componentRef.setInput('id','p1');fixture.componentRef.setInput('planId','pl1');fixture.detectChanges();await fixture.whenStable();fixture.detectChanges();
    (fixture.nativeElement.querySelector('polygon') as SVGElement).dispatchEvent(new MouseEvent('click',{bubbles:true}));fixture.detectChanges();
    const click=(label:string)=>{const button=Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>).find(item=>item.textContent?.includes(label));button?.click();fixture.detectChanges();};
    click('Preview room resize');await fixture.whenStable();fixture.detectChanges();
    const applyButton=Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>).find(item=>item.textContent?.includes('Apply revision'))!;
    expect(fixture.nativeElement.textContent).toContain('I understand this edit uses unverified regulatory evidence');
    expect(applyButton.disabled).toBe(true);
    (fixture.nativeElement.querySelector('input[aria-label="Acknowledge edit warnings"]') as HTMLInputElement).click();fixture.detectChanges();
    applyButton.click();await fixture.whenStable();
    expect(api.applyEditCandidate).toHaveBeenCalledWith('p1','pl1','candidate1',true);
  });

  it('uses the exact confirmation to request a preliminary report', async () => {
    const plan = {
      planId:'pl1',projectId:'p1',revisionId:'r1',versionNumber:1,geometryHash:'g',landRevisionId:'l1',requirementsRevisionId:'q1',
      geometry:{schemaVersion:'1',projectId:'p1',planId:'pl1',landRevisionId:'l1',requirementsRevisionId:'q1',coordinateSystem:{type:'Local',unit:'m',origin:{x:0,y:0},xDirection:'East',yDirection:'North'},floors:[]},
      validation:{validationId:'v1',validatorVersion:'1',geometryHash:'g',geometryValid:true,requirementsMatch:true,regulatoryEvidenceStatus:'Unavailable',hasBlockingIssues:false,validatedAtUtc:'2026-11-28T00:00:00Z'},confirmation:null,createdAtUtc:'2026-11-28T00:00:00Z',changeSummary:null,notice:'Preliminary',
    };
    const confirmation={confirmationId:'c1',projectId:'p1',planId:'pl1',confirmedRevisionId:'r1',geometryHash:'g',validationId:'v1',confirmedAtUtc:'2026-11-29T00:00:00Z',warningAcknowledgement:false,publication:'Preliminary',notice:'Confirmed'};
    const api={getPlan:()=>of(plan),listPlanVersions:()=>of([]),confirmPlan:vi.fn(()=>of(confirmation)),createReport:vi.fn(()=>of({reportId:'report1',projectId:'p1',status:'Queued',stateVersion:1,existing:false,notice:'Queued'}))};
    TestBed.configureTestingModule({imports:[PlanPage],providers:[provideRouter([{path:'app/projects/:id/reports',component:ReportsStub}]),{provide:CustomerApi,useValue:api}]});
    const fixture=TestBed.createComponent(PlanPage);fixture.componentRef.setInput('id','p1');fixture.componentRef.setInput('planId','pl1');fixture.detectChanges();await fixture.whenStable();fixture.detectChanges();
    const click=(label:string)=>{const button=Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>).find(item=>item.textContent?.includes(label));button?.click();fixture.detectChanges();};
    expect(fixture.nativeElement.textContent).toContain('I understand that regulatory evidence is not verified');
    (fixture.nativeElement.querySelector('input[type=checkbox]') as HTMLInputElement).click();fixture.detectChanges();
    click('Confirm this revision');await fixture.whenStable();fixture.detectChanges();
    expect(api.confirmPlan).toHaveBeenCalledWith('p1',plan,true);
    expect(fixture.nativeElement.textContent).toContain('Create preliminary PDF report');
    click('Create preliminary PDF report');await fixture.whenStable();
    expect(api.createReport).toHaveBeenCalledWith('p1',plan,'c1');
  });

  it('restores the report action for an already-confirmed revision', async () => {
    const confirmation={confirmationId:'c-existing',projectId:'p1',planId:'pl1',confirmedRevisionId:'r1',geometryHash:'g',validationId:'v1',confirmedAtUtc:'2026-11-29T00:00:00Z',warningAcknowledgement:true,publication:'Preliminary',notice:'Confirmed'};
    const plan={planId:'pl1',projectId:'p1',revisionId:'r1',versionNumber:1,geometryHash:'g',landRevisionId:'l1',requirementsRevisionId:'q1',geometry:{schemaVersion:'1',projectId:'p1',planId:'pl1',landRevisionId:'l1',requirementsRevisionId:'q1',coordinateSystem:{type:'Local',unit:'m',origin:{x:0,y:0},xDirection:'East',yDirection:'North'},floors:[]},validation:{validationId:'v1',validatorVersion:'1',geometryHash:'g',geometryValid:true,requirementsMatch:true,regulatoryEvidenceStatus:'Unavailable',hasBlockingIssues:false,validatedAtUtc:'2026-11-28T00:00:00Z'},confirmation,createdAtUtc:'2026-11-28T00:00:00Z',changeSummary:null,notice:'Preliminary'};
    const api={getPlan:()=>of(plan),listPlanVersions:()=>of([]),createReport:vi.fn(()=>of({reportId:'report1',projectId:'p1',status:'Queued',stateVersion:1,existing:false,notice:'Queued'}))};
    TestBed.configureTestingModule({imports:[PlanPage],providers:[provideRouter([{path:'app/projects/:id/reports',component:ReportsStub}]),{provide:CustomerApi,useValue:api}]});
    const fixture=TestBed.createComponent(PlanPage);fixture.componentRef.setInput('id','p1');fixture.componentRef.setInput('planId','pl1');fixture.detectChanges();await fixture.whenStable();fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('This exact plan revision is confirmed.');
    expect(fixture.nativeElement.textContent).toContain('Create preliminary PDF report');
    expect(fixture.nativeElement.textContent).not.toContain('Confirm this revision');
  });
});
