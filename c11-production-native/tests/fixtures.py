#!/usr/bin/env python3
"""Original deterministic synthesized test tones. No sampled or third-party audio."""
import argparse
from array import array
import math
from pathlib import Path
import shutil
import wave
import xml.etree.ElementTree as ET

p=argparse.ArgumentParser()
p.add_argument("out",type=Path)
p.add_argument("--production",action="store_true",help="Generate long recordings for the production profile")
args=p.parse_args()
base=args.out.resolve()
duration=108 if args.production else 3
rate=8000 if args.production else 12000
folder=base/"SyntheticAudio"
folder.mkdir(parents=True,exist_ok=True)
root=ET.Element("DJ_PLAYLISTS",Version="1.0.0")
collection=ET.SubElement(root,"COLLECTION")
for index in range(1,57):
    folder_path=folder/("Side A" if index%2 else "Side B")
    folder_path.mkdir(exist_ok=True)
    filename=folder_path/f"Example {index:02}.wav"
    if index==56:
        shutil.copyfile(folder/"Side A/Example 01.wav",filename)
    else:
        with wave.open(str(filename),"wb") as w:
            w.setparams((1,2,rate,0,"NONE","none"))
            def pcm(i):
                t=i/rate
                pulse=.22 if (i+index*20)%4200 < 650 else .05
                return int(32767*pulse*math.sin(2*math.pi*(100+index*5)*t))
            if args.production:
                segment=array("h",(pcm(i) for i in range(rate*3))).tobytes()
                w.writeframes(segment*(duration//3))
            else:
                w.writeframes(array("h",(pcm(i) for i in range(36000))).tobytes())
    title=f"Synthetic C11 Track {index:02}"
    if index==55: title="Synthetic C11 Track 01 (Radio Edit)"
    if index==1: title+=" (Extended Mix)"
    location="file://localhost/fictional/"+filename.relative_to(base).as_posix().replace(" ","%20")
    fields={"TrackID":f"{index:05}","Name":title,"Artist":"Fictional Producer A" if index<=13 else "Fictional Producer B",
            "Genre":"Tech House" if index<=40 else "House" if index<49 else "Breakbeat",
            "TotalTime":str(duration+4 if index==54 else duration),"Tonality":"8A","Location":location}
    if index not in (6,12,19,25,32,39,43,45): fields["AverageBpm"]=str(116+(index%22))
    ET.SubElement(collection,"TRACK",fields)
ET.SubElement(collection,"TRACK",TrackID="9999",Name="Synthetic C11 Stream",Artist="Fictional Producer A",
              Genre="Tech House",AverageBpm="126",Location="https://outside.invalid/private/track.wav",TotalTime="3")
collection.set("Entries",str(len(collection)))
ET.ElementTree(root).write(base/"Synthetic Collection.xml",encoding="utf-8",xml_declaration=True)
(base/"Unsafe Declaration.xml").write_text('<!DOCTYPE DJ_PLAYLISTS SYSTEM "https://outside.invalid/xxe"><DJ_PLAYLISTS/>')
