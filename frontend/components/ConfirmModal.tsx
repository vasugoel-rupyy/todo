"use client";
import React from 'react';

export default function ConfirmModal({ open, title, message, onConfirm, onCancel }: {
  open: boolean;
  title?: string;
  message?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;
  return (
    <div style={{position:'fixed',inset:0,display:'flex',alignItems:'center',justifyContent:'center',background:'rgba(0,0,0,0.4)'}}>
      <div style={{background:'white',padding:16,borderRadius:8,width:320,maxWidth:'90%'}}>
        <h3 style={{margin:'0 0 8px'}}>{title || 'Confirm'}</h3>
        <p style={{margin:'0 0 12px'}}>{message || 'Are you sure?'}</p>
        <div style={{display:'flex',justifyContent:'flex-end',gap:8}}>
          <button onClick={onCancel} style={{padding:'6px 10px'}}>Cancel</button>
          <button onClick={onConfirm} style={{padding:'6px 10px',background:'#ef4444',color:'white',border:'none',borderRadius:6}}>Delete</button>
        </div>
      </div>
    </div>
  );
}
