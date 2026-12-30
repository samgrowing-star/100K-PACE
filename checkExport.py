import fitdecode,collections,xml.etree.ElementTree as ET,sys
name=sys.argv[1] if len(sys.argv)>1 else 'sample'
groups=collections.defaultdict(list)
with fitdecode.FitReader(name+'.fit',check_crc=fitdecode.CrcCheck.RAISE) as reader:
 for msg in reader:
  if msg.frame_type==fitdecode.FIT_FRAME_DATA:groups[msg.name].append({f.name:f.value for f in msg.fields})
print({k:len(v) for k,v in groups.items()},groups['session'],groups['record'][0],groups['lap'][0])
root=ET.parse(name+'.tcx')
assert len(root.findall('.//{*}Trackpoint'))==len(groups['record'])
assert len(root.findall('.//{*}Lap'))==len(groups['lap'])
assert groups['session'][0]['sport']=='cycling'
assert groups['record'][0]['power']==int(root.find('.//{*}Watts').text)
