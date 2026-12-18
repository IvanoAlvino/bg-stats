export const config = { enabled: true, verified: true, token: "synthetic" };
export const xml = `<items><item id="42" type="boardgame">
<name type="primary" value="Moon &amp; Sky"/><minplayers value="2"/>
<image>http://127.0.0.1/ignore</image>
<link type="boardgamedesigner" value="Rae"/>
<statistics><ratings><average value="7.5"/><averageweight value="2.1"/>
<ranks><rank name="boardgame" value="107"/><rank name="family" value="Not Ranked"/></ranks>
</ratings></statistics></item></items>`;
export const response = (body = xml) =>
  new Response(body, {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
