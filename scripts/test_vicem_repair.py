"""Live local integration test. Creates one tagged test request and retains its audit trail."""
import argparse
parser=argparse.ArgumentParser()
target=parser.add_mutually_exclusive_group(required=True)
target.add_argument('--create-test',action='store_true')
target.add_argument('--resume-test',type=int)
existing=parser.parse_args().resume_test
import json,urllib.request as http,urllib.error,atexit
from pathlib import Path
folder=Path.home()/'Downloads'/'Atlas-VICEM'
client=http.build_opener(http.ProxyHandler({}))
accounts={}
def req(path,body=None,token=None,method=None,expect=200):
    headers={'Content-Type':'application/json'}
    if token: headers['Authorization']='Bearer '+token
    req=http.Request('http://127.0.0.1:3000/api'+path,data=None if body is None else json.dumps(body).encode(),headers=headers,method=method)
    try:
        with client.open(req,timeout=28) as res:
            data=json.load(res)
            assert res.status==expect,(path,res.status,expect)
            return data
    except urllib.error.HTTPError as e:
        if e.code!=expect:
            print(path,e.code,e.read().decode()[:240] if path!='/auth/signin' else '')
            raise
        print('blocked',path,e.code)
def call(c,path,body=None,method=None,expect=200):
    if c not in accounts:
        pw=(folder/(c+'.txt')).read_text(encoding='utf-8-sig').splitlines()[3].split(': ',1)[1]
        accounts[c]=req('/auth/signin',{'email':c+'@vicem.test','password':pw,'type':'CLIENT'})
    return req('/requests'+path,body,accounts[c]['accessToken'],method,expect)
@atexit.register
def close():
    for a in accounts.values(): req('/auth/logout',{'refreshToken':a['refreshToken']},a['accessToken'])

from datetime import date,timedelta
def repair(c,path='',body=None,expect=200):
    if c not in accounts:call(c,'/review-profile')
    return req('/vicem/repairs'+path,body,accounts[c]['accessToken'],expect=expect)
print('teams',repair('pkt')['teams'])
r=call('xnl','',{'title':'[TEST] Kiểm tra con lăn băng tải 1190','description':'Mô phỏng tiếng ồn bất thường. Chỉ kiểm tra luồng phần mềm, không thực hiện ngoài hiện trường.','priority':'MEDIUM','estimatedDuration':1,'asset':{'id':1168},'customFields':[]}) if not existing else call('xnl','/'+str(existing))
if not r['title'].startswith('[TEST]') or r['reviewTeamId']!=7: raise ValueError('Expected a test ticket from XNL')
i='/'+str(r['id'])
print(i,r['customId'],r['reviewTeamId'])
assert r['reviewTeamId']==7
if not r.get('workshopSignedAt'):
    call('qd.xsc',i+'/sign/workshop',{},'PATCH',403)
    call('pkt',i+'/sign/engineering',{},'PATCH',409)
    repair('pkt',i,{'action':'ASSIGN','revision':0},404)
    r=call('pqd.xnl',i+'/sign/workshop',{},'PATCH')
    print(r['workshopSignedBy'])
if not r.get('engineeringSignedAt'):
    repair('pkt',i,expect=404)
    r=call('pkt',i+'/sign/engineering',{},'PATCH')
    print(r['engineeringSignedBy'])
d=repair('pkt',i)
def step(c,action,note='',stage=None,status=200,**kw):
    global d
    body=dict(revision=d['ticket']['revision'],action=action,note=note)
    body.update(kw)
    v=repair(c,i,body,status)
    if status==200:
        assert v['ticket']['stage']==stage,v
        print(c,action,stage)
        d=v
def rev():return d['ticket']['revision']
due=str(date.today()+timedelta(days=2))
if rev()==0:
    repair('xsc',i,expect=404)
    step('pkt','ASSIGN','Sai đơn vị',status=400,teamId=4,deadline=due)
    step('pkt','ASSIGN','Mô phỏng kiểm tra con lăn và báo cáo kết quả.','ASSIGNED',teamId=6,deadline=due)
if rev()==1:
    step('pkt','ASSIGN','Trùng',status=409,revision=0,teamId=6,deadline=due)
    step('xnl','START',status=403)
    step('qd.xnl','ACCEPT','Nghiệm thu sớm',status=403)
    step('xsc','START','','ACTIVE')
if rev()==2:step('xsc','REPORT','Đã mô phỏng kiểm tra vị trí phát tiếng ồn.','ACTIVE')
if rev()==3:step('xsc','SUBMIT','Đã mô phỏng xử lý con lăn.','INSPECTION')
if rev()==4:
    step('qd.xsc','ACCEPT','Sai xưởng',status=403)
    step('qd.xnl','REWORK',status=400)
    step('qd.xnl','REWORK','Bổ sung kết quả chạy thử mô phỏng.','ACTIVE')
if rev()==5:step('xsc','SUBMIT','Chạy thử mô phỏng đạt, không còn tiếng ồn.','INSPECTION')
if rev()==6:step('qd.xnl','ACCEPT','Đạt yêu cầu trong kịch bản thử nghiệm.','DONE')
step('xsc','REPORT','Sau nghiệm thu',status=403)
assert rev()==7 and len(d['events'])==7
for c in ['xnl','pkt','qd.xnl','xsc']:
    row=next(t for t in repair(c)['tickets'] if t['id']==r['id'])
    assert row['stage']=='DONE' and not row['actions']
print('PASS',r['customId'])
