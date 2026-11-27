"""Publish unmasked pixel differences; no invented percentage of functional equivalence."""
import json
from pathlib import Path
from PIL import Image,ImageChops,ImageStat
from browser_client import ROOT
def main():
    rows=[]
    for width in (1440,390):
        for label in ('home','search','guide','about','news','activity','login'):
            a=Image.open(ROOT/'evidence'/f'reference-{label}-{width}.png').convert('RGB')
            b=Image.open(ROOT/'evidence'/f'final-{label}-{width}.png').convert('RGB')
            size=(max(a.width,b.width),max(a.height,b.height));x=Image.new('RGB',size,'white');y=x.copy();x.paste(a,(0,0));y.paste(b,(0,0))
            diff=ImageChops.difference(x,y);stat=ImageStat.Stat(diff);r,g,bl=diff.split();maximum=ImageChops.lighter(ImageChops.lighter(r,g),bl);hist=maximum.histogram();changed=sum(hist[17:]);pixels=size[0]*size[1]
            path=ROOT/'evidence'/f'diff-{label}-{width}.png';diff.point(lambda v:min(v*4,255)).save(path)
            rows.append({'page':label,'viewport_width':width,'reference_size':a.size,'replica_size':b.size,'dimensions_equal':a.size==b.size,'mean_absolute_channel_difference_0_255':round(sum(stat.mean)/3,6),'pixels_with_any_channel_difference_over_16_percent':round(changed/pixels*100,6),'diff_image':str(path)})
    report={'method':'Unmasked RGB comparison on a white canvas at maximum image dimensions. Threshold counts a pixel when any channel differs by more than 16. No claim of identical private backend or full semantic equivalence.','comparisons':rows}
    (ROOT/'evidence/visual-comparison.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),'utf-8')
    print(json.dumps(rows,ensure_ascii=False,indent=2))
if __name__=='__main__':main()
