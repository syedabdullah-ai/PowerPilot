import streamlit as st
from db.repository import rows

CLOCK = [f"{i//4:02}:{i%4*15:02}" for i in range(96)]


def clock(i):
    return CLOCK[i%96] + (" +1d" if i>=96 else "")


def save(c, sql, values):
    with c:
        c.execute(sql, values)
    st.session_state.rev += 1
    st.rerun()


def edit(c, table, apps):
    items = {r["id"]:r for r in rows(c,table)}
    def label(i):
        if not i:
            return "Add new"
        r = items[i]
        if table=="need":
            return f"{i} · {r['member']} / {apps[r['appliance_id']]['name']}"
        return r.get("name") or f"{clock(r['start'])} – {clock(r['end'])}"
    i = st.selectbox("Select "+table,[0,*items],format_func=label)
    r = items.get(i,{})
    with st.form(f"{table}-{i}-{st.session_state.rev}"):
        if table=="appliance":
            name = st.text_input("Appliance name",r.get("name","")).strip()
            watts = st.number_input("Watts",1,100000,r.get("watts",60))
            p = st.slider("Default priority",1,5,r.get("priority",3))
            eligible = st.checkbox("Allow backup",bool(r.get("backup_eligible")))
            fields = dict(name=name,watts=watts,priority=p,backup_eligible=eligible)
        else:
            need = table=="need"
            a,b = ("earliest","deadline") if need else ("start","end")
            left,right = st.columns(2)
            start = left.selectbox(a.title(),range(96),r.get(a,72),format_func=clock)
            end = right.selectbox(b.title(),range(96),r.get(b,88)%96,format_func=clock)
            st.caption("An end at or before the start means the following day.")
            fields = {a:start,b:end+96*(end<=start)}
            if need:
                name = st.text_input("Member or group",r.get("member","")).strip()
                device = st.selectbox("Device",list(apps),list(apps).index(r.get("appliance_id",next(iter(apps)))),
                                      format_func=lambda k:f"{k} · {apps[k]['name']}")
                duration = st.number_input("Requested minutes",15,1440,r.get("duration_min",60),15)
                minimum = st.number_input("Minimum minutes",0,1440,r.get("minimum_minutes",30),15)
                p = st.slider("Priority · 4–5 essential",0,5,r.get("priority",0),help="0 inherits the appliance default on save")
                split = st.checkbox("Allow breaks",bool(r.get("interruptible",1)))
                fields.update(member=name,appliance_id=device,duration_min=duration,
                              minimum_minutes=minimum,priority=p or apps[device]["priority"],interruptible=split)
            else:
                fields["source"]="Manual"
        if st.form_submit_button("Save "+table,type="primary"):
            if "" in fields.values():
                st.error("Enter a name.")
            elif table=="need" and (minimum>duration or minimum%15 or duration%15):
                st.error("Use 15-minute increments and keep minimum within duration.")
            elif i:
                save(c,f"UPDATE {table} SET "+",".join(k+"=?" for k in fields)+" WHERE id=?",[*fields.values(),i])
            else:
                save(c,f"INSERT INTO {table}(household_id,"+",".join(fields)+") VALUES(1,"+
                     ",".join("?" for k in fields)+")",tuple(fields.values()))
    if i:
        if table=="appliance" and any(n["appliance_id"]==i for n in rows(c,"need")):
            st.info("Move or delete linked needs before deleting this appliance.")
        elif st.button("Delete "+table):
            save(c,f"DELETE FROM {table} WHERE id=?",(i,))


def household(c,h,b,apps):
    home,devices,needs,windows = st.tabs(["Home & battery","Appliances","Members & needs","Outages"])
    with home:
        with st.form("home"):
            name = st.text_input("Household",h["name"]).strip()
            area = st.text_input("Area",h["area"]).strip()
            budget = st.number_input("Daily budget · PKR",0.,value=h["budget"])
            if st.form_submit_button("Save home"):
                if name and area:
                    save(c,"UPDATE household SET name=?,area=?,budget=?",(name,area,budget))
                st.error("Enter name and area.")
        with st.form("battery"):
            cols = st.columns(2)
            values = [cols[j%2].number_input(title,low,high,b[key],step=.01,format="%.3f")
                      for j,(key,title,low,high) in enumerate([
                          ("voltage","Voltage · V",.1,1000.),("ah","Capacity · Ah",0.,100000.),
                          ("soc","Charge · fraction",0.,1.),("min_soc","Reserve · fraction",0.,1.),
                          ("efficiency","Efficiency · fraction",.001,1.),("inverter_w","Inverter · W",0.,1000000.)])]
            if st.form_submit_button("Save battery"):
                save(c,"UPDATE battery SET voltage=?,ah=?,soc=?,min_soc=?,efficiency=?,inverter_w=?",values)
    with devices:
        edit(c,"appliance",apps)
    with needs:
        if apps:
            edit(c,"need",apps)
        else:
            st.info("Add an appliance first.")
    with windows:
        edit(c,"outage",apps)
