import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';

@Component({
  selector: 'app-placeholder',
  template: `<h2>{{ title }}</h2>
    <p>Coming in a later phase.</p>`,
})
export class Placeholder {
  protected readonly title = inject(ActivatedRoute).snapshot.data['title'];
}

@Component({
  selector: 'app-forbidden',
  template: `<h2>No access</h2>
    <p>Your role cannot read orders or customers. Ask an administrator to assign you a role.</p>`,
})
export class Forbidden {}
