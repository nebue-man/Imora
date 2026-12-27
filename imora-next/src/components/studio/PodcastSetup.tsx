/** What only the Podcast Space page shows: camera angles, numbers and equipment. */
export default function PodcastSetup() {
  return (
    <>
      {/* Camera Setup */}
      <section className="setup" id="setup">
        <div className="container">
          <div className="room-head">
            <div>
              <h2>Three camera angles.</h2>
            </div>
            <p>Both packages come with three cameras, each recording its own feed. You take all the raw
               footage with you.</p>
          </div>
          <div className="setup-grid">
            <div className="cam-card">
              <div className="lens"></div>
              <h3>Wide master</h3>
              <p>Locked-off two-shot covering the whole table. The safety angle — always rolling,
                 and always usable.</p>
            </div>
            <div className="cam-card">
              <div className="lens"></div>
              <h3>Host close-up</h3>
              <p>Tighter portrait framing on the host chair, shallow depth of field, set slightly
                 off-axis so eyelines stay natural rather than straight down the barrel.</p>
            </div>
            <div className="cam-card">
              <div className="lens"></div>
              <h3>Guest close-up</h3>
              <p>Mirrored framing on the guest side. Matched lens and colour profile, so cuts
                 between hosts and guests never jump.</p>
            </div>
          </div>
        </div>
      </section>

      {/* Specs */}
      <section className="pspecs">
        <div className="container">
          <div className="pspecs-in">
            <div><h4>3</h4><span>Camera angles</span></div>
            <div><h4>4K</h4><span>Recording resolution</span></div>
            <div><h4>4</h4><span>Guests seated</span></div>
            <div><h4>4</h4><span>Microphones</span></div>
          </div>
        </div>
      </section>

      {/* Equipment */}
      <section className="kit" id="kit">
        <div className="container">
          <div className="room-head">
            <div>
              <h2>What&rsquo;s in the Space.</h2>
            </div>
            <p>Cameras, audio equipment and monitoring come with the packages. Lighting and acoustic treatment come with every hire.</p>
          </div>
          <div className="kit-group">
            {[
              { cat: 'Cameras',   item: 'Canon EOS 5D Mark IV',            desc: 'Full-frame bodies on the wide master and both close-ups, matched for colour.', qty: '×3' },
              { cat: 'Lenses',    item: '24–70mm f/2.8 & 85mm f/1.8',      desc: 'Zoom on the master for framing flexibility, primes on the close-ups for separation.', qty: '×3' },
              { cat: 'Audio',     item: 'Broadcast dynamic microphones on boom arms', desc: 'One per seat, each recorded to its own track so voices can be balanced separately.', qty: '×4' },
              { cat: 'Audio',     item: 'Multi-channel audio interface',    desc: 'Isolated inputs with backup recording, so a single failure never costs the session.', qty: '×1' },
              { cat: 'Lighting',  item: 'Bi-colour LED key and fill panels',desc: 'Softboxed key per seat plus a hair light, dialled to suit skin tone rather than a preset.', qty: '×5' },
              { cat: 'Lighting',  item: 'RGB accent tubes',                 desc: 'Background colour on the treated wall — subtle by default, tunable to brand.', qty: '×4' },
              { cat: 'Treatment', item: 'Broadband acoustic panels and bass traps', desc: 'Wall and corner treatment to kill flutter echo, so the room sounds controlled, not dead.', qty: 'Full wall' },
              { cat: 'Monitoring',item: 'Closed-back headphones and a confidence monitor', desc: 'Everyone hears the mix as it\'s recorded; the host can see framing at all times.', qty: '×4' },
              { cat: 'Delivery',  item: 'Raw video and audio files',       desc: 'With a package, every camera and microphone is its own file, ready for you or your editor.', qty: 'Per session' },
            ].map((row, i) => (
              <div className="kit-row" key={i}>
                <div className="cat">{row.cat}</div>
                <div className="item">{row.item}<span>{row.desc}</span></div>
                <div className="qty">{row.qty}</div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  )
}
