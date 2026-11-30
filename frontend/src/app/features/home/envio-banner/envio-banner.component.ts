import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';

@Component({
  selector: 'app-envio-banner',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './envio-banner.component.html',
  styleUrl: './envio-banner.component.css'
})
export class EnvioBannerComponent {
  readonly logoUrl = 'https://res.cloudinary.com/dsv1gdgya/image/upload/v1770388940/logo-invert_ghucfi.png';
}
