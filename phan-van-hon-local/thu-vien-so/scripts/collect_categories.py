import concurrent.futures as cf,json,re
from bs4 import BeautifulSoup
from collect import ROOT,fetch,key,card_records
def main():
    soup=BeautifulSoup((ROOT/'evidence/source-tra-cuu-truc-tuyen.html').read_text('utf-8'),'html.parser')
    categories=[o['value'] for o in soup.select('select[name=category] option') if o['value']!='all']
    pages=json.loads((ROOT/'data/pages.json').read_text('utf-8'));records=json.loads((ROOT/'data/catalog.json').read_text('utf-8'));lookup={r['id']:r for r in records};failure={};routes=[];membership={c:[] for c in categories}
    with cf.ThreadPoolExecutor(max_workers=4) as pool:
        for cat,(route,html,status) in zip(categories,pool.map(fetch,['/tra-cuu-truc-tuyen?category='+c for c in categories])):
            if status!=200:failure[route]=status;continue
            s=BeautifulSoup(html,'html.parser');nums=[int(a.text.strip()) for a in s.select('.pagination a') if a.text.strip().isdigit()];last=max(nums or [1])
            routes.extend((cat,'/tra-cuu-truc-tuyen?category='+cat+('&page='+str(n) if n>1 else '')) for n in range(1,last+1))
        for i,((cat,_),(route,html,status)) in enumerate(zip(routes,pool.map(fetch,[u for _,u in routes])),1):
            if status!=200:failure[route]=status;continue
            pages[route]=key(route)
            for row in card_records(html):
                membership[cat].append(row['id'])
                if row['id'] not in lookup:lookup[row['id']]=row
                lookup[row['id']].setdefault('category_ids',[])
                if cat not in lookup[row['id']]['category_ids']:lookup[row['id']]['category_ids'].append(cat)
            if i%50==0:print('Category pages',i,'of',len(routes),flush=True)
    (ROOT/'data/categories.json').write_text(json.dumps(membership,ensure_ascii=False,indent=2),'utf-8')
    (ROOT/'data/pages.json').write_text(json.dumps(pages,ensure_ascii=False,indent=2),'utf-8')
    (ROOT/'data/catalog.json').write_text(json.dumps(list(lookup.values()),ensure_ascii=False,indent=2),'utf-8')
    (ROOT/'evidence/category-collection.json').write_text(json.dumps({'pages':len(routes),'records_by_category':{c:len(set(ids)) for c,ids in membership.items()},'failures':failure},ensure_ascii=False,indent=2),'utf-8')
    print('Categories complete',len(routes),'failures',len(failure),flush=True)
if __name__=='__main__':main()
