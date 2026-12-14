import { useState } from 'react';

/**
 * Stores inventory filters and the selected tab. useSync owns the lists.
 */
export function useInventory() {
  const [inventorySearch, setInventorySearch] = useState('');
  const [inventoryLoteosSearch, setInventoryLoteosSearch] = useState('');
  const [inventoryLoteoFilter, setInventoryLoteoFilter] = useState('');
  const [inventoryTab, setInventoryTab] = useState('lotes');

  return {
    inventorySearch,
    setInventorySearch,
    inventoryLoteosSearch,
    setInventoryLoteosSearch,
    inventoryLoteoFilter,
    setInventoryLoteoFilter,
    inventoryTab,
    setInventoryTab,
  };
}
