import { useEffect, useRef, useState } from 'react';
import type { MouldShape, LengthUnit } from '../core/plaster.ts';
import { mmPerLength } from '../core/plaster.ts';
import type { PieceModel } from '../data/types.ts';
import { loadPiece } from '../model/pieces.ts';
import { onModelAdded } from '../model/store.ts';
import { Choice } from './fields.tsx';
import type { CutDirection, CutThrough, MouldScene, SceneMould, ScenePiece, Shown } from './mouldScene.ts';

const inMm = (shape: MouldShape, unit: LengthUnit): SceneMould => {
  const mm = mmPerLength(unit);
  return shape.kind === 'box'
    ? { kind: 'box', x: shape.length * mm, y: shape.width * mm, z: shape.height * mm }
    : { kind: 'cylinder', radius: (shape.diameter / 2) * mm, z: shape.height * mm };
};

const NOT_HERE = 'The 3D model isn\'t on this device yet. It will appear once it has synced. The weights are already right.';

/** `waiting` is what to say until the model arrives. `shape` is left out while the mould box has no size, or is too small for the piece. */
export function MouldView({ model, shape, unit, waiting = NOT_HERE }: { model: PieceModel; shape?: MouldShape; unit: LengthUnit; waiting?: string }) {
  const holder = useRef<HTMLDivElement>(null);
  const [scene, setScene] = useState<MouldScene>();
  const [piece, setPiece] = useState<ScenePiece>();
  const [message, setMessage] = useState<string>();
  const [arrived, setArrived] = useState(0);
  const [shown, setShown] = useState<Shown>('both');
  const [cut, setCut] = useState<CutDirection>('front');
  const [through, setThrough] = useState<CutThrough>('both');
  const [position, setPosition] = useState(50);

  useEffect(() => {
    let ended = false;
    let made: MouldScene | undefined;
    import('./mouldScene.ts').then(({ MouldScene }) => {
      if (ended || !holder.current) return;
      made = new MouldScene(holder.current);
      setScene(made);
    }).catch(() => { if (!ended) setMessage('This browser could not start the 3D view. The weights are not affected.'); });
    return () => { ended = true; made?.dispose(); setScene(undefined); };
  }, []);

  useEffect(() => onModelAdded(id => { if (id === model.id) setArrived(n => n + 1); }), [model.id]);

  const { id, mmPerUnit, fillInside } = model;
  const turned = model.rotation.join();
  useEffect(() => {
    let ended = false;
    const rotation = turned.split(',').map(Number);
    loadPiece(id, rotation).then(loaded => {
      if (ended) return;
      setPiece(loaded && { ...loaded, rotation, mmPerUnit, fillInside });
      setMessage(loaded ? undefined : waiting);
    }, (e: Error) => { if (!ended) setMessage(e.message); });
    return () => { ended = true; };
  }, [id, turned, mmPerUnit, fillInside, arrived]);

  const mould = shape && inMm(shape, unit);
  const mouldKey = JSON.stringify(mould);
  useEffect(() => {
    if (scene && piece) scene.show(piece, mould, shown, cut, through, position / 100);
  }, [scene, piece, mouldKey, shown, cut, through, position]);

  return (
    <section>
      <h2>3D view</h2>
      <div ref={holder} className="view3d" role="img" aria-label={`3D view of ${model.fileName} in the mould`} hidden={message !== undefined} />
      {message && <p className="message" role="status">{message}</p>}
      <ul className="legend">
        {shape && shown !== 'piece' && <li className="plaster">Plaster</li>}
        {(!shape || shown !== 'mould') && <li className="piece">Piece</li>}
        {fillInside && shape && shown === 'both' && cut !== 'off' && through === 'both' && <li className="inside">Inside of the piece, no plaster</li>}
      </ul>
      {shape ? (
        <div className="pair cut">
          <Choice label="Show" value={shown} onChange={setShown} options={[['both', 'Both'], ['piece', 'Piece'], ['mould', 'Mould']]} />
          <Choice label="Section cut" value={cut} onChange={setCut} options={[['off', 'Off'], ['front', 'Front'], ['side', 'Side'], ['level', 'Level']]} />
          {shown === 'both' && cut !== 'off' && (
            <Choice label="Cut through" value={through} onChange={setThrough} options={[['both', 'Both'], ['mould', 'Mould only']]} />
          )}
          {cut !== 'off' && (
            <label className="field">
              <span className="field-label">Cut position</span>
              <input type="range" min={0} max={100} value={position} onChange={e => setPosition(Number(e.target.value))} />
            </label>
          )}
        </div>
      ) : <p className="hint">Enter a mould box big enough for the piece to see the plaster around it.</p>}
    </section>
  );
}
