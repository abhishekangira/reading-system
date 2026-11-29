import { useState } from 'react';
import { useStore, type Displace } from '../lib/storeContext';
import { useBookFields } from '../lib/useBookFields';
import { BookFields } from '../components/BookFields';
import { slotName } from '../lib/slots';
import type { Slot } from '../lib/types';
import { go } from '../lib/router';
import { BookSearch } from '../components/BookSearch';
import { SlotChooser } from '../components/flows';

export function AddBook({ slot: slotParam, mode: modeParam }: { slot?: string; mode?: string }) {
  const store = useStore();
  const f = useBookFields();
  const freeSlot: Slot | undefined = !store.inSlot('primary') ? 'primary' : !store.inSlot('secondary') ? 'secondary' : undefined;
  const [slot, setSlot] = useState<Slot>(slotParam === 'secondary' || slotParam === 'primary' ? slotParam : freeSlot ?? 'primary');
  const [mode, setMode] = useState<'start' | 'queue'>(modeParam === 'start' || modeParam === 'queue' ? modeParam : store.inSlot(slot) ? 'queue' : 'start');
  const [displace, setDisplace] = useState<Displace>('up_next');
  const occupant = store.inSlot(slot);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.valid) return;
    const book = store.addBook(f.toInput(), { mode, slot }, displace);
    go(mode === 'start' ? '#/' : `#/book/${book.id}`);
  };

  return (
    <div className="page add-book">
      <header className="page-head">
        <h1>Add a book</h1>
      </header>

      <BookSearch onPick={f.fill} autoFocus />

      <form className="add-form" onSubmit={submit}>
        <h2 className="h-small">Details</h2>
        <BookFields f={f} />

        <h2 className="h-small">Where does it go?</h2>
        <SlotChooser value={slot} onChange={setSlot} legend="add-slot" />
        <fieldset className="choice">
          <label className="radio">
            <input type="radio" name="mode" checked={mode === 'start'} onChange={() => setMode('start')} />
            <span>Start reading it now</span>
          </label>
          <label className="radio">
            <input type="radio" name="mode" checked={mode === 'queue'} onChange={() => setMode('queue')} />
            <span>Add to the {slotName(slot).toLowerCase()} queue for later</span>
          </label>
        </fieldset>
        {mode === 'start' && occupant && (
          <fieldset className="choice">
            <legend>{occupant.title} is in this slot. Where should it go?</legend>
            <label className="radio">
              <input type="radio" name="add-displace" checked={displace === 'up_next'} onChange={() => setDisplace('up_next')} />
              <span>Back to the top of the queue</span>
            </label>
            <label className="radio">
              <input type="radio" name="add-displace" checked={displace === 'paused'} onChange={() => setDisplace('paused')} />
              <span>Paused, to pick up later</span>
            </label>
          </fieldset>
        )}
        <div className="form-actions">
          <a className="btn ghost" href="#/">
            Cancel
          </a>
          <button className="btn primary" disabled={!f.valid}>
            {mode === 'start' ? 'Add and start' : 'Add to queue'}
          </button>
        </div>
      </form>
    </div>
  );
}
