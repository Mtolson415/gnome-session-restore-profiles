from gi.repository import Gio, GLib
import sys
b=Gio.bus_get_sync(Gio.BusType.SESSION)
def call(method,args=None):
 return b.call_sync('org.gnome.Mutter.DisplayConfig','/org/gnome/Mutter/DisplayConfig','org.gnome.Mutter.DisplayConfig',method,args,None,0,5000).unpack()
serial,monitors,_,_=call('GetCurrentState')
layouts=[]
x=0
for spec,modes,_ in sorted(monitors)[:int(sys.argv[1])]:
 mode=modes[0]
 layouts.append((x,0,1.,0,x==0,[(spec[0],mode[0],{})]))
 x+=mode[1]
call('ApplyMonitorsConfig', GLib.Variant('(uua(iiduba(ssa{sv}))a{sv})',(serial,1,layouts,{})))
