#!/usr/bin/env python3
"""Sync diário do dashboard X1 Spy WPP MX (ZapData -> GitHub Pages)."""
import json, os, sys, time, subprocess, urllib.request, urllib.error, hashlib, shutil, sqlite3
from datetime import datetime, timedelta, timezone, date

REPO = os.path.dirname(os.path.abspath(__file__))
SECRETS = os.path.expanduser('~/Library/Application Support/x1-spy-dash/secrets.json')
HIST = os.path.join(REPO, 'data', 'history.json')
ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpldmJ6eHhnd3NiYnh6d3dzemFnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM2OTYwMzQsImV4cCI6MjA5OTI3MjAzNH0.hOFQSgGE04I7fhEbiIIF4E2AtOOciicNOL37bCfBJtc'
BASE = 'https://hz-funcoes.zapdata.co/rest/v1/'
UID = '53621b1e-1b45-40ff-9cdf-67eb0a10634e'
RATE = 5.7
MXNRATE = 0.285425
BASE_MXN = 100
OFFER_START = '2026-11-15'
SPY = {'120251705141680507','120251705148500507','120251705149260507','120251705150320507','120251684725370507','120251685732430507','120251685733270507','120251685733710507','120251630151820507','120251607645030507','120251477026830507','120251110717560507','120251110687080507','120251040333760507'}
OPT = {
 '120251040333760507':'LINK_CLICKS',
 '120251110717560507':'OFFSITE_CONVERSIONS','120251110687080507':'OFFSITE_CONVERSIONS',
 '120251477026830507':'OFFSITE_CONVERSIONS','120251607645030507':'OFFSITE_CONVERSIONS','120251630151820507':'OFFSITE_CONVERSIONS',
 '120251684725370507':'CONVERSATIONS','120251685732430507':'CONVERSATIONS','120251685733270507':'CONVERSATIONS','120251685733710507':'CONVERSATIONS',
 '120251705141680507':'OFFSITE_CONVERSIONS','120251705148500507':'OFFSITE_CONVERSIONS','120251705149260507':'OFFSITE_CONVERSIONS','120251705150320507':'OFFSITE_CONVERSIONS',
}
EXTRA_ADS = {
 '120251705142440507':('Df7nxponTgu','120251705141680507','https://www.instagram.com/p/Df7nxponTgu/'),
 '120251705149130507':('Df7nwmaHjsG','120251705148500507','https://www.instagram.com/p/Df7nwmaHjsG/'),
 '120251705150140507':('Df7nxGbHuXT','120251705149260507','https://www.instagram.com/p/Df7nxGbHuXT/'),
 '120251705151010507':('ad7','120251705150320507',''),
 '120251705151450507':('ad6','120251705150320507',''),
 '120251705151990507':('ad8','120251705150320507',''),
 '120251705152280507':('ad5','120251705150320507','https://www.instagram.com/p/Df7nxXGHtTa/'),
 '120251705152810507':('ad1','120251705150320507','https://www.instagram.com/p/Df7nxGbHuXT/'),
 '120251705152930507':('ad3','120251705150320507','https://www.instagram.com/p/Df7nxponTgu/'),
 '120251705153230507':('ad2','120251705150320507',''),
 '120251705153900507':('ad4 gastante','120251705150320507',''),
 '120251705154170507':('ad9','120251705150320507','https://www.instagram.com/p/Df7nxXGHtTa/'),
 '120251685732850507':('Df7nxGbHuXT','120251685732430507','https://www.instagram.com/p/Df7nxGbHuXT/'),
 '120251685733660507':('Df7nwmaHjsG','120251685733270507','https://www.instagram.com/p/Df7nwmaHjsG/'),
 '120251685734070507':('Df7nxponTgu','120251685733710507','https://www.instagram.com/p/Df7nxponTgu/'),
 '120251684776030507':('ad7','120251684725370507',''),
 '120251684776020507':('ad6','120251684725370507',''),
 '120251684776040507':('ad8','120251684725370507',''),
 '120251684725390507':('ad5','120251684725370507','https://www.instagram.com/p/Df7nxXGHtTa/'),
 '120251684725410507':('ad1','120251684725370507','https://www.instagram.com/p/Df7nxGbHuXT/'),
 '120251684725430507':('ad3','120251684725370507','https://www.instagram.com/p/Df7nxponTgu/'),
 '120251684725420507':('ad2','120251684725370507',''),
 '120251684725380507':('ad4 gastante','120251684725370507',''),
 '120251684776050507':('ad9','120251684725370507','https://www.instagram.com/p/Df7nxXGHtTa/'),
}
def log(msg):
    print(datetime.now().astimezone().strftime('%Y-%m-%d %H:%M:%S'), msg, flush=True)

def load_secrets():
    return json.load(open(SECRETS))

def save_secrets(s):
    os.makedirs(os.path.dirname(SECRETS), exist_ok=True)
    tmp = SECRETS + '.tmp'
    with open(tmp, 'w') as f: json.dump(s, f)
    os.chmod(tmp, 0o600)
    os.replace(tmp, SECRETS)

def refresh_if_needed(s):
    # reload from disk first (another sync may have refreshed)
    try:
        latest = load_secrets()
        if latest.get('zapdata_auth', {}).get('expires_at', 0) > s.get('zapdata_auth', {}).get('expires_at', 0):
            s.clear(); s.update(latest)
    except Exception:
        pass
    a = s['zapdata_auth']
    if time.time() >= float(a.get('expires_at', 0)) - 120:
        try:
            body = json.dumps({'refresh_token': a['refresh_token']}).encode()
            req = urllib.request.Request('https://hz-funcoes.zapdata.co/auth/v1/token?grant_type=refresh_token', data=body, headers={'apikey': ANON, 'Content-Type': 'application/json'})
            n = json.loads(urllib.request.urlopen(req, timeout=20).read())
            a.update(n); s['zapdata_auth'] = a; save_secrets(s); log('ZapData token renovado')
        except urllib.error.HTTPError as e:
            txt = e.read().decode('utf-8','ignore')
            if 'already_used' in txt:
                latest = load_secrets(); s.clear(); s.update(latest)
                if time.time() < float(s['zapdata_auth'].get('expires_at', 0)) - 5:
                    return s['zapdata_auth']['access_token']
            raise
    return s['zapdata_auth']['access_token']

def api(path, tok, method='GET', body=None):
    headers = {'apikey': ANON, 'Authorization': 'Bearer ' + tok, 'Content-Type': 'application/json'}
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(BASE + path, data=data, headers=headers, method=method)
    return json.loads(urllib.request.urlopen(req, timeout=40).read())


def nala_cookie(s, force=False):
    if not force and s.get('nalapay_cookie'):
        return s['nalapay_cookie']
    db = os.path.expanduser('~/Library/Application Support/Google/Chrome/Default/Cookies')
    tmp = '/tmp/nalapay_ck.db'
    shutil.copy(db, tmp)
    con = sqlite3.connect(tmp)
    row = con.execute("select host_key, encrypted_value from cookies where host_key='app.nalapay.com.br' and name='session'").fetchone()
    con.close()
    if not row: raise RuntimeError('cookie NalaPay não encontrado no Chrome')
    host, enc = row[0], bytes(row[1])
    ct = enc[3:] if enc[:3] in (b'v10', b'v11') else enc
    pw = subprocess.check_output(['security','find-generic-password','-s','Chrome Safe Storage','-w']).decode().strip()
    key = hashlib.pbkdf2_hmac('sha1', pw.encode(), b'saltysalt', 1003, 16)
    proc = subprocess.run(['openssl','enc','-d','-aes-128-cbc','-K',key.hex(),'-iv',(b' '*16).hex(),'-nopad'], input=ct, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    val = proc.stdout
    if len(val) > 32 and val[:32] == hashlib.sha256(host.encode()).digest(): val = val[32:]
    pad = val[-1] if val else 0
    if 1 <= pad <= 16: val = val[:-pad]
    s['nalapay_cookie'] = val.decode()
    save_secrets(s)
    return s['nalapay_cookie']

def fetch_nalapay(s, today):
    url = 'https://api.nalapay.com.br/dashboard/transactions?page=1&limit=200&date_period=custom&start_date=' + OFFER_START + '&end_date=' + today.isoformat() + '&currency=MXN&status=APPROVED&type=all'
    for attempt in range(2):
        cookie = nala_cookie(s, force=(attempt == 1))
        try:
            req = urllib.request.Request(url, headers={'Authorization': 'Bearer ' + cookie, 'Accept': 'application/json', 'User-Agent': 'Mozilla/5.0'})
            data = json.loads(urllib.request.urlopen(req, timeout=25).read()).get('data', [])
            return [x for x in data if x.get('description') == 'Activación acceso X1 MX' and x.get('status') == 'APPROVED' and x.get('type') == 'PAYMENT' and x.get('currency') == 'MXN']
        except urllib.error.HTTPError as e:
            if e.code in (401,403) and attempt == 0:
                s.pop('nalapay_cookie', None); continue
            raise
    return []

def brt_today():
    return (datetime.now(timezone.utc) - timedelta(hours=3)).date()


def apply_friendly_names(hist):
    days = hist['days']; ads = hist['ads']; camps = hist['campaigns']
    def group_key(aid):
        a = ads.get(aid, {})
        return a.get('post_url') or aid
    agg = {}
    for aid, a in ads.items(): agg.setdefault(group_key(aid), {'sales':0,'leads':0,'spend':0.0})
    for day in days.values():
        for aid, a in (day.get('ads') or {}).items():
            if aid not in ads: continue
            g = agg.setdefault(group_key(aid), {'sales':0,'leads':0,'spend':0.0})
            g['sales'] += a.get('sales',0) or 0; g['leads'] += a.get('leads',0) or 0; g['spend'] += a.get('spend_usd',0) or 0
    order = sorted(agg.items(), key=lambda kv: (-kv[1]['sales'], -kv[1]['leads'], -kv[1]['spend'], str(kv[0])))
    labels = {}
    for idx, (k, g) in enumerate(order, 1): labels[k] = f'Criativo {idx}'
    for aid, a in ads.items():
        if 'original_name' not in a: a['original_name'] = a.get('name') or aid
        a['name'] = labels.get(group_key(aid), a.get('name') or aid)
    # map old shortcodes to friendly labels for campaign display names
    code_to_label = {}
    for aid, a in ads.items():
        k = group_key(aid); lab = labels.get(k)
        if not lab: continue
        pu = a.get('post_url') or ''
        if pu:
            code = pu.rstrip('/').split('/')[-1]
            if code: code_to_label[code] = lab
        on = a.get('original_name') or ''
        if on and len(on) >= 8 and on not in ('1', '1 — Cópia', 'ad1','ad2','ad3','ad4','ad5','ad6','ad7','ad8','ad9','ad4 gastante'):
            code_to_label[on] = lab
    for cid, c in camps.items():
        name = c.get('name') or ''
        disp = name
        for code, lab in sorted(code_to_label.items(), key=lambda kv: -len(kv[0])):
            if code in disp: disp = disp.replace(code, lab)
        c['display_name'] = disp

def main():
    os.chdir(REPO)
    s = load_secrets()
    zap_ok = True
    try:
        tok = refresh_if_needed(s)
        contacts = api(f'inbox_contacts?user_id=eq.{UID}&select=id,created_at,phone,name,ad_source_id,tags&order=created_at.desc&limit=1000', tok)
        summary = api('rpc/dashboard_sales_summary', tok, 'POST', {
            'p_user_id': UID,
            'p_start': '2026-11-15T03:00:00.000Z',
            'p_end': f'{brt_today().isoformat()}T23:59:59.000-03:00',
            'p_prev_start': '2026-11-01T03:00:00.000Z',
            'p_instance_ids': None, 'p_product_ids': None,
            'p_rates': {'BRL': 1, 'USD': RATE, 'MXN': MXNRATE},
            'p_history_limit': 500, 'p_history_offset': 0,
        })
        camp_rows = api(f'ads_campaigns?user_id=eq.{UID}&select=campaign_id,name,status,objective,daily_budget,last_synced_at&limit=200', tok)
    except Exception as e:
        log('ZapData indisponível (seguindo só com NalaPay): ' + repr(e))
        zap_ok = False; contacts = []; summary = {'history': []}; camp_rows = []
    # full campaign rows for new campaigns may be paginated? limit 200 covers 102
    hist = json.load(open(HIST))
    offer = hist['offer']
    campaigns = hist['campaigns']
    ads = hist['ads']
    days = hist['days']
    # campaign metadata current
    for c in camp_rows:
        cid = c.get('campaign_id')
        if cid not in SPY: continue
        meta = campaigns.get(cid, {'id': cid})
        meta.update({'id': cid, 'name': c.get('name') or meta.get('name') or cid, 'status': c.get('status') or meta.get('status'), 'objective': c.get('objective') or 'OUTCOME_SALES'})
        if c.get('daily_budget') is not None:
            meta['daily_budget_usd'] = round(float(c['daily_budget']), 2)
        meta['optimization_goal'] = OPT.get(cid, meta.get('optimization_goal') or ('CONVERSATIONS' if 'CONVERSAS' in (meta.get('name') or '').upper() else 'OFFSITE_CONVERSIONS'))
        campaigns[cid] = meta
    # ensure ads metadata for new ads
    for aid,(n,c,p) in EXTRA_ADS.items():
        ads[aid] = ads.get(aid, {'id': aid, 'name': n, 'campaign_id': c, 'post_url': p})
    # ensure days up to today
    today = brt_today()
    start = date.fromisoformat(OFFER_START)
    if today < start: today = start
    d = start
    while d <= today:
        days.setdefault(d.isoformat(), {'date': d.isoformat(), 'campaigns': {}, 'ads': {}, 'sales': []})
        d += timedelta(days=1)
    # Update Meta daily metrics for yesterday and today from ZapData RPC
    for dd in ([today - timedelta(days=1), today] if zap_ok else []):
        ds = dd.isoformat()
        if ds not in days: continue
        try:
            rows = api('rpc/ads_campaign_period_totals', tok, 'POST', {'p_user_id': UID, 'p_since': ds, 'p_until': ds, 'p_account_ids': None})
        except Exception as e:
            log(f'RPC {ds} erro {e}'); continue
        by = {}
        for r in rows or []:
            if r.get('campaign_id') in SPY:
                by[r['campaign_id']] = r
        day = days[ds]
        for cid in SPY:
            r = by.get(cid)
            if r is None: continue
            c = day['campaigns'].setdefault(cid, {'leads':0,'sales':0,'revenue_brl':0,'sales_upsell':0,'upsell_revenue_brl':0})
            c['spend_usd'] = round(r.get('spend') or 0, 4)
            c['spend_brl'] = round((r.get('spend') or 0) * RATE, 4)
            c['impressions'] = int(r.get('impressions') or 0)
            c['link_clicks'] = int(r.get('clicks') or 0)
            c['conversations'] = int(r.get('messaging_conversations_started') or 0)
    old_sales_flat = [ev for day in days.values() for ev in day.get('sales', [])] if not zap_ok else []
    prev_sales_flat = [ev for day in days.values() for ev in day.get('sales', [])]
    # rebuild summaries and leads & sales on all days
    for day in days.values():
        sm = day.setdefault('summary', {})
        sm.update({'sales_total':0,'sales_upsell_total':0,'revenue_brl':0.0,'upsell_revenue_brl':0.0,
                   'spend_usd':round(sum((c.get('spend_usd') or 0) for c in day['campaigns'].values()),4),
                   'spend_brl':round(sum((c.get('spend_brl') or 0) for c in day['campaigns'].values()),4),
                   'impressions':sum(int(c.get('impressions') or 0) for c in day['campaigns'].values()),
                   'link_clicks':sum(int(c.get('link_clicks') or 0) for c in day['campaigns'].values()),
                   'conversations':sum(int(c.get('conversations') or 0) for c in day['campaigns'].values())})
        if zap_ok: sm['leads_total'] = 0
        for c in day['campaigns'].values():
            if zap_ok: c['leads']=0
            c['sales']=0; c['revenue_brl']=0; c['sales_upsell']=0; c['upsell_revenue_brl']=0
        for a in day['ads'].values():
            if zap_ok: a['leads']=0
            a['sales']=0; a['revenue_brl']=0; a['sales_upsell']=0
        day['sales'] = []
    cby = {c['id']: c for c in contacts}
    def is_spy(c):
        aid = c.get('ad_source_id')
        a = ads.get(aid)
        if a: return a.get('campaign_id') in SPY
        return 'lead-x1mx' in (c.get('tags') or [])
    for c in contacts:
        b = (datetime.fromisoformat(c['created_at']) - timedelta(hours=3)).date().isoformat()
        if b not in days or not is_spy(c): continue
        days[b]['summary']['leads_total'] += 1
        aid = c.get('ad_source_id')
        if not aid: continue
        if aid not in ads:
            ads[aid] = {'id': aid, 'name': aid[-6:], 'campaign_id': 'unknown', 'post_url': ''}
        a = ads.get(aid)
        cid = a.get('campaign_id') if a else None
        ad = days[b]['ads'].setdefault(aid, {'leads':0,'sales':0,'revenue_brl':0,'sales_upsell':0})
        ad['leads'] += 1
        for dkey in [b]:
            if cid in SPY:
                cc = days[dkey]['campaigns'].setdefault(cid, {'leads':0,'sales':0,'revenue_brl':0,'sales_upsell':0,'upsell_revenue_brl':0})
                cc['leads'] += 1
    # ZapData sales (spy only) for matching contacts/attribution
    zap_sales = []
    if zap_ok:
        for zs in summary.get('history', []):
            c = cby.get(zs['contact_id'])
            if not c or not is_spy(c): continue
            zap_sales.append({'s': zs, 'c': c, 'ts': datetime.fromisoformat(zs['at'])})
    else:
        for ev in old_sales_flat:
            zap_sales.append({'s': {'at': ev['at'], 'amount': ev.get('amount_mxn',0)}, 'c': {'name': ev.get('name'), 'phone': ev.get('phone'), 'ad_source_id': ev.get('ad_id'), 'tags': ev.get('tags',[])}, 'ts': datetime.fromisoformat(ev['at'])})
    nala = []
    try:
        nala = fetch_nalapay(s, today)
        log(f'NalaPay {len(nala)} transações X1 aprovadas')
    except Exception as e:
        log('NalaPay indisponível: ' + repr(e))
    used = set()
    final_sales = []
    if nala:
        for tx in sorted(nala, key=lambda x: x.get('paidAt') or x.get('createdAt') or ''):
            tstr = tx.get('paidAt') or tx.get('createdAt')
            t_utc = datetime.fromisoformat(tstr.replace('Z','+00:00'))
            amt = (tx.get('amount') or 0) / 100.0
            best = None; bestdiff = 1e9
            for i, z in enumerate(zap_sales):
                if i in used: continue
                zamt = z['s'].get('amount') or 0
                diff = abs((z['ts'] - t_utc).total_seconds())
                if abs(zamt - amt) < 0.01 and diff <= 1200 and diff < bestdiff:
                    best = i; bestdiff = diff
            c = None; aid = None; cid = None; source = 'nalapay'
            if best is not None:
                used.add(best); z = zap_sales[best]; c = z['c']; source = 'nalapay+zapdata'
                aid = c.get('ad_source_id'); a = ads.get(aid) if aid else None
                cid = a.get('campaign_id') if a and a.get('campaign_id') in SPY else None
                if not zap_ok:
                    ev_old = old_sales_flat[best] if best < len(old_sales_flat) else {}
                    cid = ev_old.get('campaign_id') or cid; aid = ev_old.get('ad_id') if ev_old else aid
            val = amt * MXNRATE; base = min(amt, BASE_MXN) * MXNRATE; up = max(amt - BASE_MXN, 0) * MXNRATE
            final_sales.append({'at': t_utc.isoformat(), 'time': (t_utc - timedelta(hours=3)).strftime('%H:%M'), 'name': (c.get('name') if c else '') or 'Cliente NalaPay', 'phone': str((c.get('phone') if c else '') or ''), 'campaign_id': cid, 'ad_id': aid if cid else None, 'amount_mxn': amt, 'value_brl': round(val,4), 'base_brl': round(base,4), 'upsell_brl': round(up,4), 'has_upsell': amt > BASE_MXN, 'tags': (c.get('tags') if c else ['NalaPay SPEI']), 'source': source})
        # any ZapData sale not present in NalaPay (fallback)
        for i, z in enumerate(zap_sales):
            if i in used: continue
            zs = z['s']; c = z['c']; t_utc = z['ts']; amt = zs.get('amount') or 0
            aid = c.get('ad_source_id'); a = ads.get(aid) if aid else None; cid = a.get('campaign_id') if a and a.get('campaign_id') in SPY else None
            val = amt * MXNRATE; base = min(amt, BASE_MXN) * MXNRATE; up = max(amt - BASE_MXN, 0) * MXNRATE
            final_sales.append({'at': t_utc.isoformat(), 'time': (t_utc - timedelta(hours=3)).strftime('%H:%M'), 'name': c.get('name') or '', 'phone': str(c.get('phone') or ''), 'campaign_id': cid, 'ad_id': aid if cid else None, 'amount_mxn': amt, 'value_brl': round(val,4), 'base_brl': round(base,4), 'upsell_brl': round(up,4), 'has_upsell': amt > BASE_MXN, 'tags': c.get('tags') or [], 'source': 'zapdata'})
    else:
        for z in zap_sales:
            zs = z['s']; c = z['c']; t_utc = z['ts']; amt = zs.get('amount') or 0
            aid = c.get('ad_source_id'); a = ads.get(aid) if aid else None; cid = a.get('campaign_id') if a and a.get('campaign_id') in SPY else None
            val = amt * MXNRATE; base = min(amt, BASE_MXN) * MXNRATE; up = max(amt - BASE_MXN, 0) * MXNRATE
            final_sales.append({'at': t_utc.isoformat(), 'time': (t_utc - timedelta(hours=3)).strftime('%H:%M'), 'name': c.get('name') or '', 'phone': str(c.get('phone') or ''), 'campaign_id': cid, 'ad_id': aid if cid else None, 'amount_mxn': amt, 'value_brl': round(val,4), 'base_brl': round(base,4), 'upsell_brl': round(up,4), 'has_upsell': amt > BASE_MXN, 'tags': c.get('tags') or [], 'source': 'zapdata'})
    if nala:
        final_sales = [x for x in final_sales if x.get('source') != 'zapdata']
    elif zap_ok and prev_sales_flat:
        # NalaPay fora do ar: preserva o histórico dela e reatribui o que casar com o ZapData
        matched = set(); merged = []
        for prev in prev_sales_flat:
            pt = datetime.fromisoformat(prev['at'].replace('Z','+00:00'))
            pamt = prev.get('amount_mxn') or 0
            best = None; bestdiff = 1e9
            for j, z in enumerate(final_sales):
                if j in matched: continue
                diff = abs((datetime.fromisoformat(z['at']) - pt).total_seconds())
                if abs((z.get('amount_mxn') or 0) - pamt) < 0.01 and diff <= 1200 and diff < bestdiff:
                    best = j; bestdiff = diff
            if best is not None:
                matched.add(best); z = dict(final_sales[best])
                z['at'] = prev['at']; z['time'] = (pt - timedelta(hours=3)).strftime('%H:%M'); z['source'] = 'nalapay+zapdata'
                merged.append(z)
            else:
                merged.append(prev)
        final_sales = merged
    for ev in final_sales:
        dkey = (datetime.fromisoformat(ev['at']) - timedelta(hours=3)).date().isoformat()
        if dkey not in days: continue
        days[dkey]['sales'].append(ev)
        amt = ev['amount_mxn']; val = ev['value_brl']; up = ev['upsell_brl']
        sm = days[dkey]['summary']
        sm['sales_total'] += 1; sm['sales_upsell_total'] += (1 if amt > BASE_MXN else 0)
        sm['revenue_brl'] = round(sm.get('revenue_brl',0)+val,4); sm['upsell_revenue_brl'] = round(sm.get('upsell_revenue_brl',0)+up,4)
        aid = ev.get('ad_id'); cid = ev.get('campaign_id')
        if aid:
            ad = days[dkey]['ads'].setdefault(aid, {'leads':0,'sales':0,'revenue_brl':0,'sales_upsell':0})
            ad['sales'] += 1; ad['revenue_brl'] = round(ad.get('revenue_brl',0)+val,4); ad['sales_upsell'] = ad.get('sales_upsell',0)+(1 if amt > BASE_MXN else 0)
        if cid:
            cc = days[dkey]['campaigns'].setdefault(cid, {'leads':0,'sales':0,'revenue_brl':0,'sales_upsell':0,'upsell_revenue_brl':0})
            cc['sales'] += 1; cc['revenue_brl'] = round(cc.get('revenue_brl',0)+val,4); cc['sales_upsell'] = cc.get('sales_upsell',0)+(1 if amt > BASE_MXN else 0); cc['upsell_revenue_brl'] = round(cc.get('upsell_revenue_brl',0)+up,4)
    # round & sort
    for day in days.values():
        for c in day['campaigns'].values():
            for k in ['spend_usd','spend_brl','revenue_brl','sales_upsell','upsell_revenue_brl']:
                if k in c: c[k] = round(c.get(k,0) or 0, 4)
        for a in day['ads'].values():
            for k in ['spend_usd','spend_brl','revenue_brl']:
                if k in a: a[k] = round(a.get(k,0) or 0, 4)
        day['sales'].sort(key=lambda x: x['at'])
        sm = day['summary']; sm['base_revenue_brl'] = round(sm.get('revenue_brl',0) - sm.get('upsell_revenue_brl',0),4)
        sm['revenue_brl'] = round(sm.get('revenue_brl',0),4); sm['upsell_revenue_brl'] = round(sm.get('upsell_revenue_brl',0),4)
    hist = {'updated_at': datetime.now(timezone.utc).isoformat().replace('+00:00','Z'), 'offer': offer, 'campaigns': campaigns, 'ads': ads, 'days': days}
    apply_friendly_names(hist)
    old = open(HIST).read() if os.path.exists(HIST) else ''
    new = json.dumps(hist, ensure_ascii=False, separators=(',',':'))
    # avoid updated_at-only diff? still update every run maybe useful heartbeat; but avoid git commit if only updated_at changed and no data diff? keep updated_at commit every run okay; maybe throttles. We'll check diffs by comparing data excluding updated_at? simpler commit if changed.
    # Use compact sorted keys for stable diff
    new_pretty = json.dumps(hist, ensure_ascii=False, separators=(',',':'))
    if new_pretty != old:
        with open(HIST + '.tmp','w') as f: f.write(new_pretty)
        os.replace(HIST + '.tmp', HIST)
        subprocess.run(['git','add','data/history.json'], check=True)
        r = subprocess.run(['git','diff','--cached','--quiet'])
        if r.returncode != 0:
            subprocess.run(['git','-c','user.name=painel-x1','-c','user.email=painel@users.noreply.github.com','commit','-m',f'data {today.isoformat()}'], check=True)
            subprocess.run(['git','push','origin','main'], check=True)
            log(f'publicado {today.isoformat()}')
        else:
            log('sem mudança')
    else:
        log('sem mudança')
    log(f'ok days={len(days)} sales={sum(len(x["sales"]) for x in days.values())}')

if __name__ == '__main__':
    try:
        main()
    except Exception as e:
        log('ERRO '+repr(e))
        sys.exit(1)
