import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { forkJoin } from 'rxjs';
import { AppError } from '../../core/api/app-error';
import { Button } from '../../shared/ui/button/button';
import { ErrorState } from '../../shared/ui/states/error-state';
import { StaffApi, StaffDashboard, StaffProposal, StaffTask } from './staff-api';

@Component({selector:'bm-staff-page',imports:[Button,ErrorState],changeDetection:ChangeDetectionStrategy.OnPush,template:`<header class="border-b border-border pb-6"><p class="text-xs font-semibold uppercase tracking-[.18em] text-accent">Controlled operations</p><h1 class="mt-2 text-3xl text-text">{{section()==='overview'?'Staff workspace':section()==='tasks'?'Assigned tasks':'Change proposals'}}</h1></header>
@if(error();as failure){<bm-error-state class="mt-8" [error]="failure" (retry)="load()"/>}@else{
@if(section()==='overview'&&dashboard();as d){<div class="mt-8 grid gap-8 md:grid-cols-3"><div><strong class="text-4xl text-accent">{{d.tasks.open}}</strong><p class="text-muted">Open tasks</p></div><div><strong class="text-4xl text-accent">{{d.tasks.inProgress}}</strong><p class="text-muted">In progress</p></div><div><strong class="text-4xl text-accent">{{d.pendingProposals}}</strong><p class="text-muted">Pending proposals</p></div></div><p class="mt-8 text-sm text-muted">Authorized modules: {{d.modules.join(', ')||'None'}}</p>}
@if(section()==='tasks'){<div class="mt-8 divide-y divide-border border-y border-border">@for(t of tasks();track t.taskId){<article class="grid gap-4 py-5 md:grid-cols-[1fr_auto]"><div><h2 class="text-lg text-text">{{t.title}}</h2><p class="mt-1 text-sm text-muted">{{t.module}} · {{t.status}} · project {{t.projectId}}</p></div><button bmButton size="sm" variant="secondary" type="button" [disabled]="t.status==='Completed'" (click)="advance(t)">Mark completed</button></article>}@empty{<p class="py-6 text-muted">No assigned tasks.</p>}</div>}
@if(section()==='proposals'){<div class="mt-8 divide-y divide-border border-y border-border">@for(p of proposals();track p.proposalId){<article class="grid gap-4 py-5 md:grid-cols-[1fr_auto]"><div><h2 class="text-lg text-text">{{p.targetType}} · {{p.changeType}}</h2><p class="mt-1 text-sm text-muted">{{p.module}} · {{p.status}}</p></div><button bmButton size="sm" variant="secondary" type="button" [disabled]="p.status!=='Pending'" (click)="withdraw(p)">Withdraw</button></article>}@empty{<p class="py-6 text-muted">No proposals.</p>}</div>}}
`})
export class StaffPage {
  readonly section=input<'overview'|'tasks'|'proposals'>('overview'); private readonly api=inject(StaffApi); private readonly destroyRef=inject(DestroyRef);
  protected readonly dashboard=signal<StaffDashboard|null>(null); protected readonly tasks=signal<readonly StaffTask[]>([]); protected readonly proposals=signal<readonly StaffProposal[]>([]); protected readonly error=signal<AppError|null>(null);
  constructor(){this.load();}
  protected load():void{this.error.set(null);forkJoin({dashboard:this.api.dashboard(),tasks:this.api.tasks(),proposals:this.api.proposals()}).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({next:value=>{this.dashboard.set(value.dashboard);this.tasks.set(value.tasks);this.proposals.set(value.proposals);},error:(error:AppError)=>this.error.set(error)});}
  protected advance(t:StaffTask){this.api.updateTask(t.taskId,'Completed',t.version,'Completed in staff workspace.').pipe(takeUntilDestroyed(this.destroyRef)).subscribe({next:value=>this.tasks.update(items=>items.map(item=>item.taskId===value.taskId?value:item)),error:(error:AppError)=>this.error.set(error)});}
  protected withdraw(p:StaffProposal){this.api.withdrawProposal(p.proposalId,p.rowVersion).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({next:value=>this.proposals.update(items=>items.map(item=>item.proposalId===value.proposalId?value:item)),error:(error:AppError)=>this.error.set(error)});}
}
