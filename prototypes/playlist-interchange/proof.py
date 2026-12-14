"""Fixture-only serializers, with independent DOM and playlist readback."""
from collections import Counter
from copy import deepcopy
from hashlib import sha256
import json
from pathlib import Path
import re
import sys
from urllib.parse import quote, unquote, urlsplit
from xml.dom import minidom
from xml.etree import ElementTree as ET

def digest(data): return sha256(data).hexdigest()
def require(condition, problem):
    if not condition:
        raise ValueError(problem)

def canonical_local(raw):
    parsed=urlsplit(raw)
    require(parsed.scheme=='file' and parsed.netloc in ('','localhost') and
            not parsed.query and not parsed.fragment,'unavailable local binding')
    require(not re.search(r'%(?![0-9A-Fa-f]{2})|%(?:00|0a|0d|2f|5c)',parsed.path,re.I),'unsafe path escapes')
    path=unquote(parsed.path,errors='strict')
    require(path.startswith('/synthetic/') and '\\' not in path and
            not re.search(r'[\x00-\x1f\x7f]',path) and
            not any(part in ('','.','..') for part in path.split('/')[1:]),'unsafe fixture path')
    return path

def track_attributes(track, location):
    attrs={'TrackID':track['id'],'Name':track['title'],'Artist':track['artist'],'TotalTime':str(track['seconds']),
           'AverageBpm':str(track['bpm']),'Tonality':track['key'],'Location':location,'Genre':track['genre'],'Kind':track['kind']}
    evidence=track.get('versionEvidence')
    if evidence:
        for key in ('remixer','mix'):
            if evidence[key] is not None: attrs[key.title()]=evidence[key]
    return attrs

def build_fixture(tracks):
    root=ET.Element('DJ_PLAYLISTS',Version='1.0.0')
    ET.SubElement(root,'PRODUCT',Name='rekordbox',Version='7.0.0',Company='AlphaTheta')
    collection=ET.SubElement(root,'COLLECTION',Entries=str(len(tracks)))
    for index,track in enumerate(tracks):
        path=quote('/synthetic/Écho # & 100% | '+str(index)+' [mix].wav',safe='/')
        node=ET.SubElement(collection,'TRACK',track_attributes(track,'file://localhost'+path))
        ET.SubElement(node,'TEMPO',Inizio='0.125',Bpm=str(track['bpm']),Metro='4/4',Battito='1')
        ET.SubElement(node,'POSITION_MARK',Name='Synthetic cue & marker',Type='0',Start='1.25',Num='0')
    folder=ET.SubElement(ET.SubElement(root,'PLAYLISTS'),'NODE',Name='ROOT',Type='0',Count='2')
    ids=['007','0007','007','7']
    add_playlist(folder,'Synthetic ID original',ids)
    add_playlist(folder,'Synthetic location original',[collection[0].get('Location'),collection[1].get('Location'),collection[0].get('Location')],mode='1')
    return ET.tostring(root,encoding='utf-8',xml_declaration=True)

def add_playlist(parent,name,keys,mode='0'):
    leaf=ET.SubElement(parent,'NODE',Type='1',Name=name,KeyType=mode,Entries=str(len(keys)))
    for key in keys: ET.SubElement(leaf,'TRACK',Key=key)
    return leaf

def index_source(source,expected):
    require(digest(source)==expected,'source byte revision drift')
    root=ET.fromstring(source)
    require(root.tag=='DJ_PLAYLISTS' and root.get('Version')=='1.0.0','unsupported fixture source')
    nodes=root.findall('./COLLECTION/TRACK')
    index={node.get('TrackID'):node for node in nodes}
    require(len(index)==len(nodes),'ambiguous duplicate source TrackID')
    paths=Counter(canonical_local(node.get('Location')) for node in nodes)
    locations=Counter(node.get('Location') for node in nodes)
    return root,index,paths,locations

def binding(node):
    keys=('TrackID','Name','Artist','Location','Remixer','Mix')
    return {key:node.get(key) for key in keys}

def authorize_order(source,expected,occurrences,permission):
    require(permission is True,'explicit source-binding permission required')
    _,index,paths,locations=index_source(source,expected)
    result=[]
    ids=set()
    for row in occurrences:
        occurrence,key,expected_binding=row
        require(occurrence not in ids,'duplicate occurrence identity')
        ids.add(occurrence)
        require(key in index,'missing exact source TrackID')
        node=index[key]
        require(binding(node)==expected_binding,'recording edition or source binding changed')
        require(locations[node.get('Location')]==1 and paths[canonical_local(node.get('Location'))]==1,'ambiguous local path')
        result.append(node)
    require(bool(result),'empty selection')
    return result

def candidate_outputs(nodes):
    ids=[node.get('TrackID') for node in nodes]
    # Cloning full selected entities preserves fixture cues/grids in the
    # serialized XML. How a native importer handles them is a separate gate.
    unique={node.get('TrackID'):node for node in nodes}
    root=ET.Element('DJ_PLAYLISTS',Version='1.0.0')
    ET.SubElement(root,'PRODUCT',Name='rekordbox',Version='7.0.0',Company='AlphaTheta')
    collection=ET.SubElement(root,'COLLECTION',Entries=str(len(unique)))
    for node in unique.values(): collection.append(deepcopy(node))
    folder=ET.SubElement(ET.SubElement(root,'PLAYLISTS'),'NODE',Type='0',Name='ROOT',Count='1')
    add_playlist(folder,'Synthetic fixture-only export',ids)
    m3u8=('#EXTM3U\r\n'+'\r\n'.join(canonical_local(node.get('Location')) for node in nodes)+'\r\n').encode('utf-8')
    return ET.tostring(root,encoding='utf-8',xml_declaration=True),m3u8

def independent_readback(source,xml,m3u8,expected):
    def children(node,name):
        return [entry for entry in node.childNodes if entry.nodeType==entry.ELEMENT_NODE and entry.tagName==name]
    def direct_collection(doc):
        return children(children(doc.documentElement,'COLLECTION')[0],'TRACK')
    original={node.getAttribute('TrackID'):node for node in direct_collection(minidom.parseString(source))}
    doc=minidom.parseString(xml)
    rows=direct_collection(doc)
    unique={node.getAttribute('TrackID'):node for node in rows}
    assert len(rows)==len(unique)==len(set(expected))
    for key,node in unique.items():
        assert node.attributes.items()==original[key].attributes.items()
        for name in ('TEMPO','POSITION_MARK'):
            assert [child.toxml() for child in children(node,name)]==[child.toxml() for child in children(original[key],name)]
    playlists=children(doc.documentElement,'PLAYLISTS')[0]
    leaf=children(children(playlists,'NODE')[0],'NODE')[0]
    ids=[node.getAttribute('Key') for node in children(leaf,'TRACK')]
    assert leaf.getAttribute('Entries')==str(len(expected))
    assert ids==expected
    paths=m3u8.decode('utf-8','strict').splitlines()
    assert paths.pop(0)=='#EXTM3U'
    # Independently map absolute UTF-8 entries by the source Location bytes.
    by_path={unquote(node.getAttribute('Location').removeprefix('file://localhost')):key for key,node in original.items()}
    assert [by_path[path] for path in paths]==expected
    return {'orderedIds':ids,'distinctCollectionEntries':len(unique),'cueGridSentinelsExact':True,
            'xmlSha256':digest(xml),'m3u8Sha256':digest(m3u8)}

def occurrences(root,index,mode,source_sha):
    leaves=root.findall('./PLAYLISTS/NODE/NODE')
    branch,leaf=next((i,leaf) for i,leaf in enumerate(leaves) if leaf.get('KeyType')==mode)
    location_index={}
    for key,node in index.items():
        location_index.setdefault(node.get('Location'),[]).append(key)
    rows=[]
    for ordinal,node in enumerate(leaf):
        raw=node.get('Key')
        keys=([raw] if raw in index else []) if mode=='0' else location_index.get(raw,[])
        rows.append({'occurrenceId':f'{source_sha}:0.{branch}:{ordinal}','rawKey':raw,
                     'id':keys[0] if len(keys)==1 else None,
                     'state':'resolved' if len(keys)==1 else 'ambiguous' if keys else 'missing'})
    return rows

def require_resolved(rows):
    require(all(row['state']=='resolved' for row in rows),'unresolved playlist occurrence')
    return [(row['occurrenceId'],row['id']) for row in rows]

def proof(finalized,destination,captured=None):
    assert finalized['synthetic'] is True
    source=build_fixture(finalized['tracks'])
    fingerprint=digest(source)
    root,index,*_=index_source(source,fingerprint)
    # The existing app owns finalized order and recording evidence. Bind it to
    # the exact XML fixture with TrackID and exact raw edition readback.
    tracks={track['id']:track for track in finalized['tracks']}
    for key,node in index.items():
        assert node.attrib==track_attributes(tracks[key],node.get('Location'))
    workflows={'finalized-app':list(enumerate(finalized['final']))}
    for mode in ('0','1'):
        original=occurrences(root,index,mode,fingerprint)
        edited=[original[2],original[0],original[1]]
        if captured is not None:
            sample=captured['revisions'][mode]
            assert captured['sourceSha256']==fingerprint and sample['original']==original
            assert sample['edited']==edited
        workflows['edited-keytype-'+mode]=require_resolved(edited)
    results={}
    for name,order in workflows.items():
        rows=[(slot,key,binding(index[key])) for slot,key in order]
        nodes=authorize_order(source,fingerprint,rows,True)
        outputs=candidate_outputs(nodes)
        result=independent_readback(source,*outputs,[key for _,key in order])
        (destination/(name+'.xml')).write_bytes(outputs[0])
        (destination/(name+'.m3u8')).write_bytes(outputs[1])
        results[name]=result
    fixture_row=(0,'007',binding(index['007']))
    edition=dict(fixture_row[2],Remixer='Fictional Unexpected Remix')
    relocated=source.replace(b'/synthetic/',b'/synthetic/Relocated/')
    ambiguous=source.replace(index['0007'].get('Location').encode(),index['007'].get('Location').encode())
    negatives=[
      (source,fingerprint,[fixture_row],False),
      (source,fingerprint,[(0,'999', {})],True),
      (source,fingerprint,[(0,'007',edition)],True),
      (relocated,fingerprint,[fixture_row],True),
      (ambiguous,digest(ambiguous),[fixture_row],True),
      (source,fingerprint,[fixture_row,fixture_row],True),
      (source,fingerprint,[],True),
    ]
    refused=[]
    for args in negatives:
        try: authorize_order(*args)
        except ValueError as error: refused.append(str(error))
    for source_variant,mode,expected_state in [
        (source.replace(b'Key="7"',b'Key="999"'),'0','missing'),
        (ambiguous,'1','ambiguous'),
        (source.replace(b'Key="file://localhost/synthetic/%C3%89cho',b'Key="file://localhost/synthetic/MISSING-%C3%89cho',1),'1','missing')]:
        alternate_sha=digest(source_variant)
        different_root,different_index,*_=index_source(source_variant,alternate_sha)
        parsed=occurrences(different_root,different_index,mode,alternate_sha)
        assert expected_state in [row['state'] for row in parsed]
        try: require_resolved(parsed)
        except ValueError as error: refused.append(str(error))
    assert len(refused)==len(negatives)+3
    for uri in ('file://localhost/synthetic/B%0A.wav','file://localhost/synthetic/B%2F.wav','file://localhost/synthetic/%2E%2E/B.wav','file://remote.invalid/synthetic/B.wav'):
        try: canonical_local(uri)
        except ValueError: continue
        raise AssertionError(uri)
    assert digest(source)==fingerprint
    (destination/'P02_Synthetic_Source.xml').write_bytes(source)
    return {'sourceSha256':fingerprint,'sourceBytesPreserved':True,'finalizedPayloadSha256':finalized['frameSha256'],
            'workflows':results,'bindingRefusals':refused,'unsafeLocationsRefused':4,'revisionCapturedFromP01':captured is not None,'nativeRekordbox':'outstanding'}

if __name__=='__main__':
    finalized=json.loads(Path(sys.argv[1]).read_text())
    destination=Path(sys.argv[2])
    destination.mkdir(parents=True,exist_ok=True)
    captured=json.loads(Path(sys.argv[3]).read_text()) if len(sys.argv)>3 else None
    print(json.dumps(proof(finalized,destination,captured),indent=2,ensure_ascii=False))
