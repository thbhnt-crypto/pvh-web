import zipfile, io, re, sys
sys.argv=[sys.argv[0]]
exec(open('excel_roundtrip.py',encoding='utf-8').read().split('log = []')[0])
def rewrite(data, fn):
    zin=zipfile.ZipFile(io.BytesIO(data)); out=io.BytesIO(); zout=zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED)
    for it in zin.infolist():
        b=zin.read(it.filename)
        if it.filename=='xl/worksheets/sheet1.xml': b=fn(b.decode('utf-8')).encode('utf-8')
        zout.writestr(it,b)
    zout.close(); return out.getvalue()
log=[]
# 1) Sửa 1 ô điểm D8 9.5 -> 9.0
row = psql("select g.class_id||'|'||g.subject_id||'|'||g.term_id from gradebooks g join classes c on c.id=g.class_id where c.name='11A1' and g.subject_id='TOAN' and g.term_id=1")
cls,subj,term=row.split('|')
op,xsrf=session('demo_school_staff_0001')
st,cd,data=get(op,f'/grading/gradebooks/{cls}/{subj}/export?termId={term}')
mod=rewrite(data, lambda x: re.sub(r'(<c r="D8"[^>]*><v>)9\.5(</v>)', r'\g<1>9.0\g<2>', x))
st,pv=post_form(op,xsrf,f'/grading/gradebooks/{cls}/{subj}/import/preview',{'termId':term},'sua.xlsx',mod); d=pv['data']
changed=[(r['studentCode'], r['cells'].get('TX1')) for r in d['rows'] if r.get('changed')]
log.append(f'Xem truoc file sua 1 o: {st} valid={d["valid"]} so o thay doi={d.get("changedCellCount")} | dong co thay doi: {str(changed)[:220]}')
st,cf=post_form(op,xsrf,f'/grading/gradebooks/{cls}/{subj}/import/confirm',{'termId':term,'version':d.get('version',''),'previewToken':d['previewToken']},'sua.xlsx',mod)
log.append(f'Xac nhan: {st} updatedCells={cf.get("data",{}).get("updatedCells")}')
# điểm sai phạm vi -> lỗi
bad=rewrite(data, lambda x: re.sub(r'(<c r="E8"[^>]*><v>)8\.5(</v>)', r'\g<1>11\g<2>', x))
st,pv=post_form(op,xsrf,f'/grading/gradebooks/{cls}/{subj}/import/preview',{'termId':term},'sai.xlsx',bad); d=pv['data']
errs=[r['errors'] for r in d['rows'] if r.get('errors')]
log.append(f'Xem truoc diem 11: valid={d["valid"]} canImport={d["canImport"]} loi={str(errs)[:160]}')
# 2) Sách: mẫu + 1 dòng KT-
op4,x4=session('demo_school_staff_0049')
st,cd,tpl=get(op4,'/library/excel/books/template')
def addrow(x):
    vals=['1','KT-Sach kiem thu nhap Excel','Nhom kiem thu','NXB Giao duc',2025,'','THAM_KHAO','TOAN',10,'Ke KT',2,'MUA']
    cells=''.join((f'<c r="{chr(65+i)}7"><v>{v}</v></c>' if isinstance(v,int) else f'<c r="{chr(65+i)}7" t="inlineStr"><is><t>{v}</t></is></c>') for i,v in enumerate(vals) if v!='')
    row=f'<row r="7">{cells}</row>'
    x=re.sub(r'<row r="7"[^>]*/>|<row r="7"[^>]*>.*?</row>','',x)
    return x.replace('</sheetData>',row+'</sheetData>') if '<sheetData/>' not in x else x.replace('<sheetData/>','<sheetData>'+row+'</sheetData>')
bk=rewrite(tpl,addrow)
st,pv=post_form(op4,x4,'/library/excel/books/import/preview',{},'sach.xlsx',bk); d=pv.get('data',pv)
log.append(f'Sach xem truoc: {st} valid={d.get("valid")} new={d.get("newTitlesCount")} copies={d.get("totalCopiesToCreate")} loi={d.get("fileErrors")} {[r.get("errors") for r in d.get("rows",[])]}')
st,cf=post_form(op4,x4,'/library/excel/books/import/confirm',{'previewToken':d.get('previewToken','')},'sach.xlsx',bk)
log.append(f'Sach xac nhan: {st} {str(cf.get("data",cf))[:120]}')
st,cf=post_form(op4,x4,'/library/excel/books/import/confirm',{'previewToken':d.get('previewToken','')},'sach.xlsx',bk)
log.append(f'Sach xac nhan lan 2 cung token: {st} {cf.get("code") or cf.get("title")}')
log.append('Ma vach: '+psql("select string_agg(c.barcode,',') from book_copies c join book_titles t on t.id=c.title_id where t.title like 'KT-%'"))
print('\n'.join(log).encode('ascii','backslashreplace').decode())
