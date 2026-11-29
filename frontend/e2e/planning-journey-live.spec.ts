import { expect, test } from '@playwright/test';

const liveApi = process.env['BUILDMIND_LIVE_API'];
const evidence = 'docs/application-completion/evidence';

test.describe('live planning journey', () => {
  test.skip(!liveApi, 'Set BUILDMIND_LIVE_API to run against the disposable backend.');

  test('creates requirements, generates and selects a layout, confirms it and downloads its report', async ({ page, request }, testInfo) => {
    test.setTimeout(180_000);
    const suffix=crypto.randomUUID().replaceAll('-','');
    const email=`planning-${suffix}@example.invalid`,password=`Bm!${suffix.slice(0,16)}9a`;
    expect((await request.post(`${liveApi}/api/v1/auth/register`,{data:{email,password}})).status()).toBe(201);
    const login=await request.post(`${liveApi}/api/v1/auth/login`,{data:{email,password}});expect(login.status()).toBe(200);
    const token=((await login.json()) as {accessToken:string}).accessToken,headers={Authorization:`Bearer ${token}`};
    const created=await request.post(`${liveApi}/api/v1/projects`,{headers,data:{name:`Planning journey ${suffix.slice(0,8)}`,projectType:'NewBuild',locationReference:'Disposable local evidence'}});expect(created.status()).toBe(201);
    const projectId=((await created.json()) as {id:string}).id;
    const exterior=[{x:0,y:0},{x:20,y:0},{x:20,y:30},{x:0,y:30}];
    const landResponse=await request.put(`${liveApi}/api/v1/projects/${projectId}/land`,{headers,data:{exterior,expectedCurrentLandRevisionId:null}});expect(landResponse.status()).toBe(201);
    const land=await landResponse.json() as {landRevisionId:string;exterior:Array<{x:number;y:number}>;surveyId:null};
    const confirmLand=await request.post(`${liveApi}/api/v1/projects/${projectId}/land/confirm`,{headers,data:{exterior:land.exterior,expectedCurrentLandRevisionId:land.landRevisionId}});expect(confirmLand.status()).toBe(201);
    const confirmedLand=await confirmLand.json() as {landRevisionId:string};
    const catalogueResponse=await request.get(`${liveApi}/api/v1/projects/${projectId}/requirements/catalogue`,{headers});expect(catalogueResponse.status()).toBe(200);
    const catalogue=await catalogueResponse.json() as {version:string;floorCountBounds:{minimum:number};rooms:Array<{roomType:string;bounds:{minimum:number};required:boolean}>};
    const requirementsResponse=await request.put(`${liveApi}/api/v1/projects/${projectId}/requirements`,{headers,data:{expectedRevisionId:null,catalogueVersion:catalogue.version,floorCount:catalogue.floorCountBounds.minimum,groundFloorRooms:catalogue.rooms.map(room=>({roomType:room.roomType,count:Math.max(room.bounds.minimum,room.required?1:0)})),additionalSpaces:[],relationships:[],designMethod:null}});expect(requirementsResponse.status()).toBe(200);
    const requirements=await requirementsResponse.json() as {revisionId:string};
    await page.goto('/auth/sign-in');await page.getByLabel('Email').fill(email);await page.getByRole('textbox',{name:'Password',exact:true}).fill(password);await page.getByRole('button',{name:'Sign in'}).click();await expect(page).toHaveURL(/\/app\/dashboard$/);
    await page.getByRole('link',{name:/Planning journey/}).click();await page.getByRole('link',{name:/Layout generation/}).click();await page.getByRole('button',{name:'Generate layout alternatives'}).click();await expect(page.getByRole('heading',{name:'Generated alternatives'})).toBeVisible({timeout:30_000});const selectionButtons=page.getByRole('button',{name:'Select this layout'});expect(await selectionButtons.count()).toBeGreaterThan(0);let selected=false;for(let index=0;index<await selectionButtons.count();index++){const button=selectionButtons.nth(index);if(await button.isEnabled()){await button.click();selected=true;break;}}expect(selected).toBe(true);
    await expect(page.getByRole('heading',{name:'Planning layout workspace'})).toBeVisible();const acknowledgement=page.getByRole('checkbox',{name:/I understand that regulatory evidence is not verified/});await acknowledgement.check();await expect(acknowledgement).toBeChecked();await expect(page.getByRole('button',{name:'Confirm this revision'})).toBeEnabled();await page.getByRole('button',{name:'Confirm this revision'}).click();await expect(page.getByRole('button',{name:'Create preliminary PDF report'})).toBeVisible();await page.getByRole('button',{name:'Create preliminary PDF report'}).click();
    await expect(page.getByRole('heading',{name:'Project reports'})).toBeVisible();await expect(page.getByText('Ready',{exact:false}).first()).toBeVisible();await expect(page.getByRole('button',{name:'Download PDF'})).toBeEnabled();await page.screenshot({path:`${evidence}/planning-report-live-${testInfo.project.name}.png`,fullPage:true});
    const reportsResponse=await request.get(`${liveApi}/api/v1/projects/${projectId}/reports`,{headers});expect(reportsResponse.status()).toBe(200);const reports=(await reportsResponse.json()) as {reports:Array<{reportId:string;status:string}>};const report=reports.reports.find(item=>item.status==='Ready');expect(report).toBeTruthy();const pdf=await request.get(`${liveApi}/api/v1/projects/${projectId}/reports/${report!.reportId}/download`,{headers});expect(pdf.status()).toBe(200);expect(pdf.headers()['content-type']).toContain('application/pdf');expect((await pdf.body()).length).toBeGreaterThan(1000);
  });
});
